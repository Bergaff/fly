# Sensory evidence review — 2026-09-18

The sensory lab now contains a navigable literature catalogue, not imported neural recordings or an upload-and-predict system. No model is trained and no experimental stimuli are reconstructed. DoOR remains unchanged.

## Visual: natural images and motion

Schuetzenberger & Borst, iScience (2020), DOI 10.1016/j.isci.2020.101170, https://pmc.ncbi.nlm.nih.gov/articles/PMC7270611/. Figure 4 describes responses to 50 stationary scenes; figure 5 describes L2/Mi1 responses to 360-degree images moving left for 7 s and right for 7 s. The article has a CC BY-NC-ND notice; that does not establish independent rights to redistribute images or repository data.

Author repository https://github.com/borstlab/obique-planes at 43a80b3c045ef7a97c5eb030cefc2a6098746399 was inspected through the GitHub tree and README. `Data/README_Data_structure.txt` describes multi-index pandas pickles for dynamic scenes, one response per cell/image/trial and time zero at movement onset. `translimgs_L2.pkl` is 96,449,761 bytes and Mi1 81,692,877 bytes. The README's static scene section has a heading but no documented files. No LICENSE was found through GitHub's license API; images and explicit permission for redistribution were not established. Data were not downloaded, and untrusted pickle files were not executed. Do not fabricate stimulus/trace synchronization.

Turner et al. https://pmc.ncbi.nlm.nih.gov/articles/PMC9651947/ and https://datadryad.org/dataset/doi:10.5061/dryad.h44j0zpp8 describe visually evoked glomerular calcium traces, walking tracking and stimulus timing; listed collection is 53.41 GB. Individual small usable extract, access from environment, exact stimulus reconstruction and redistribution conditions not verified. G-Node https://doi.gin.g-node.org/10.12751/g-node.qeeyfz/ advertises calcium recordings for flashes/bars/motion (902 MiB, licenses CC BY-NC 4.0 and BSD); dataset/code license split and practical access still require checking.

## Taste

Snell et al., https://pmc.ncbi.nlm.nih.gov/articles/PMC9474709/ report adult second-order neuron responses to sweet/bitter substances, including overlapping regions and onset/offset responses. Water/PEG controls appear in separate experiments, not assumed paired with every stimulus. Raw data referenced by the article have not been downloaded, parsed, or cleared for distribution.

Maier et al., https://elifesciences.org/articles/67844/figures report larval responses: 197 neurons selected above 20% ΔF/F0 in 15 organs; 68% responded to one of the presented stimuli. This is selection-dependent and not the rate for all neurons, adults, or behavior. Source XLSX is linked in the UI but not imported or checked locally. Larval versus adult identity is explicit.

## Follow-up gates

Find a small data file with explicit redistribution rights; verify source checksum, stimulus identity, controls, sampling rate, animals, units, and alignment. For pickle use an isolated trusted conversion environment only after reviewing its provenance; never load arbitrary user-provided pickles. Import measured values with tests and provenance, and distinguish reconstruction, recording, published aggregate and prediction. Do not expose upload-based prediction until independently validated.

## Checks

`npm run build:pages` succeeded (Vite large chunk warning); `node --test tests/sensory-lab.test.mjs tests/connectome-arena.test.mjs` passed 6/6. Browser interactions tested in jsdom, not a real browser; Windows BAT not tested.

## Follow-up investigation — data access and prediction candidate

Ketkar et al., eLife 2022, https://zenodo.org/records/6335347, provide a 1.6 GB archive with behavior and L1/L2/L3 calcium imaging, plus stimulus files. Zenodo's web preview lists, for example, `Fig2/data/L1_staircaseStim.mat` (531.1 kB) and `L1_staircase_contrast_norm_traces.mat` (4.0 kB). Their pairing, coordinate systems, stimulus timing, sample provenance, and data license have not been confirmed from the files. The corresponding analysis code is MIT but this does not establish a license for the data. The execution environment cannot connect directly to zenodo.org (SSL_ERROR_SYSCALL), so no MAT files or archive were downloaded. Do not claim the listed files are a validated pair without inspecting the README and analysis.

The larval taste publication's figure 2 supplementary source XLSX https://cdn.elifesciences.org/articles/67844/elife-67844-fig2-figsupp2-data1-v2.xlsx is described by authors as recorded responses and p-values for sucrose before/after denatonium. Whether it contains temporal traces and control details remains unverified; direct CDN access also fails SSL_ERROR_SYSCALL in this environment. Upload of the original spreadsheet by the user could unblock inspection without requiring a large dataset download. Source https://elifesciences.org/articles/67844/figures.

Prediction candidate: https://github.com/TuragaLab/flyvis is the authors' MIT-licensed software for the published connectome-constrained optic-flow model (Lappalainen et al., Nature 2024, https://www.nature.com/articles/s41586-024-07939-3). It models neural response, not fly behavior, and was not tested or installed here. Its 45,669 simulated neurons and ~1.5 million connections make performance on ordinary hardware an open question. Specific pretrained weight/data licenses must be verified independently from the code license. A third-party browser port https://github.com/jacktheone0/flyvis-web at 0bfced0a36f977160d0065146236a70f3ecce910 reports PyTorch parity tests and includes an exported network, but no root repository license was found; neither its implementation nor its derived network was copied. Its claims and weights need independent verification before use. A user video predictor cannot responsibly be labeled validated without source data, preprocessing fidelity, held-out biological comparison, timing, and real-world performance tests. No synthetic evaluation or heavy training was run.

## Screenshot transcription — 2026-09-18

A user supplied a screenshot of eight rows from the source spreadsheet associated with Figure 2—figure supplement 2. Values and date/prep labels were transcribed manually into `src/views/taste-observations.tsx` and displayed as individual bars with descriptive means (before 0.36066375, after 0.29015875; n=4 each). The figure describes larval C7 calcium responses to 500 mM sucrose before/after 10 mM denatonium; the screenshot itself states `Sucr500`, `before`/`after`, prep/date and `resp_DF/F0`. This is not a time series, not an adult or behavioral measure, not a water control, and the pairing of rows is not inferred. Original XLSX has not been directly obtained or compared, so transcription is clearly marked and should be checked when available. Source figure notes report no significant change; no new statistical test was computed. JSON export includes these caveats.

Build and sensory/Arena tests passed 6/6 after integration. Preview server exists on port 5173; no Windows or real-browser verification. Visual recording import and user-photo/video prediction remain unimplemented; model candidate and direct-host network restrictions are described above.

## L1 staircase data supplied by user

User uploaded original MAT v5 files despite appended `.txt` names. `L1_staircaseStim.mat` SHA-256 efd147e0eb9fe76ed0a582f724540925b5448d8281a9ca934c601f53389be5a3 has `responses` 66×901, `flyIDs` 66, `fly_resp` 9×901, `fly_mean` 901, and `stimulus` 901. We verified all nine fly means are ROI averages grouped by fly ID and the global mean is the average across these nine fly means. Stimulus codes 0..8 convert per authors' `staircase_stim_analysis.m` to levels 0,.25,.5,.75,1,.75,.5,.25,0. The publication states stimulus and responses were interpolated to 10 Hz and trial averaged, hence 901 samples cover 90 seconds; do not infer onset relative to original experiment or turn this into a single-fly raw recording. `L1_staircase_contrast_norm_traces.mat` SHA-256 f817e1194c7afbe4f59fca31adc9eb01a378e71c8469188563cd82acbed26145 has normalized step responses for 54 ROIs and fly IDs; it is NOT the same as the full 66-ROI trace and is not used to display the time series.

`tools/convert-ketkar-l1.py` uses scipy/numpy to validate the provided file and creates a lightweight JSON in `public/local-sensory/`; this directory is Git-ignored pending verification of the data license, but Vite serves it and the build copies it if present, so do not deploy those build outputs publicly without checking rights. The video tab can load this JSON locally and synchronizes a schematic full-field grayscale stimulus to the published fly-average traces; it explicitly distinguishes reconstructed visual stimulus from original and neural response from behavior. If the local JSON is absent, the UI requests it rather than inventing data. The L1 graph is not a natural video or prediction for arbitrary input. Screenshot taste data still await XLSX verification. Model inference remains unimplemented. Build succeeds; 7/7 tests pass, including a jsdom test with the user-supplied local JSON (this test skips in a clean checkout). No Windows or real browser test.

## Sound catalogue

Zhou et al. https://elifesciences.org/articles/08477 report calcium responses in vPN1 in male Drosophila to pulse and sine courtship songs and white-noise control, figure 5 (80 dB). The sound tab is a cited literature entry, not an audio player or trained model; no measurements or sound files have been imported. Animal movement and neural signals remain distinct.
