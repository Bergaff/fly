"""Generate physical turn traces. See FlyGym 2.1.1 tutorial 4d."""
import csv
from pathlib import Path
import numpy as np
from flygym import Simulation
from flygym.anatomy import BodySegment, ContactBodiesPreset
from flygym.compose import FlatGroundWorld
from flygym_demo.complex_terrain import (
    HybridTurningController, HybridControllerObservation, LocomotionAction,
    PreprogrammedSteps, apply_locomotion_action, make_locomotion_fly,
)
from flygym.utils.math import Rotation3D


def generate(seeds, path):
    f = make_locomotion_fly(name="actor", add_adhesion=True)
    world = FlatGroundWorld()
    world.add_fly(f, [0, 0, .8], Rotation3D("quat", [1, 0, 0, 0]),
                  bodysegs_with_ground_contact=ContactBodiesPreset.TIBIA_TARSUS_ONLY,
                  add_ground_contact_sensors=False)
    sim = Simulation(world)
    steps = PreprogrammedSteps()
    dofs = f.get_actuated_jointdofs_order("position")
    thorax = f.get_bodysegs_order().index(BodySegment("c_thorax"))
    initial = LocomotionAction(joint_angles=steps.default_pose_by_dof_order(dofs),
                               adhesion_onoff=np.ones(6, dtype=bool))
    with Path(path).open("w", newline="") as out:
        writer = csv.writer(out, lineterminator="\n")
        writer.writerow("seed,drive_l,drive_r,t,x,y,z,yaw,up".split(","))
        for seed in seeds:
            for pair in ((.4, 1.2), (1.2, .4), (.8, .8)):
                ctrl = HybridTurningController(timestep=sim.timestep,
                    preprogrammed_steps=steps, output_dof_order=dofs)
                sim.reset()
                ctrl.reset(seed=seed)
                apply_locomotion_action(sim, f.name, initial)
                sim.warmup()
                rows = []
                for i in range(round(.35/sim.timestep)):
                    obs = HybridControllerObservation.from_sim(sim, f.name)
                    apply_locomotion_action(sim, f.name, ctrl.step(np.array(pair), obs))
                    sim.step_with_profile()
                    if (i+1) % round(.005/sim.timestep) == 0:
                        x, y, z = sim.get_body_positions(f.name)[thorax]
                        a, b, c, d = sim.get_body_rotations(f.name)[thorax]
                        yaw = np.arctan2(2*(a*d+b*c), 1-2*(c*c+d*d))
                        rows.append([(i+1)*sim.timestep, x, y, z, yaw, 1-2*(b*b+c*c)])
                trace = np.array(rows)
                trace[:, 4] = np.unwrap(trace[:, 4])
                for row in trace:
                    writer.writerow([seed, *pair, *row.round(8)])
                print(seed, pair, trace[-1].round(2), trace[:,5].min().round(2), flush=True)


if __name__ == "__main__":
    generate(range(20, 32), "turns.csv")
