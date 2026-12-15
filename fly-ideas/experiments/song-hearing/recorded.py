"""Resting, pulse-coupled leaky integrate-and-fire network with delta synapses."""
import numpy as np
from numba import njit


@njit(cache=True)
def recorded(ptr, targets, weights, sign, drive, times, blocked, duration,
             threshold, tau, inhibition, glusign, lag, refractory, limit, recovery,probe):
    """External trains are forced on clamped cells. Return counts and edge visits.
    All arrivals at one time are summed before thresholding. No tonic current.
    Without input a subthreshold cell can never fire, so decay can be lazy.
    """
    n = len(sign)
    v = np.zeros(n)
    last = np.full(n,-1,np.int32)
    ready = np.zeros(n,np.int32)
    touched = np.empty(n,np.int32)
    impulse = np.zeros(n)
    count = np.zeros(n,np.int16)
    ring = np.empty((lag,n),np.int32)
    sizes = np.zeros(lag,np.int32)
    trace = np.zeros(duration,np.int32)
    used = 0
    k = 0
    decay = np.exp(-np.arange(duration+2)/tau)
    previous = np.full(n,-duration-1,np.int32)
    fraction = 1. - .8*np.exp(-np.arange(duration+2)/recovery)
    for t in range(duration):
        slot = t % lag
        m = 0
        for z in range(sizes[slot]):
            i = ring[slot,z]
            s = sign[i]
            if s == 0:
                continue
            if s == 2:
                s = glusign
            gain = 1. if s == 1 else -inhibition
            if previous[i] >= 0:
                gain *= fraction[t-previous[i]]
            previous[i] = t
            used += ptr[i+1]-ptr[i]
            if used > limit:
                return count, -used, trace
            for e in range(ptr[i],ptr[i+1]):
                j = targets[e]
                if blocked[j] or ready[j] > t:
                    continue
                if last[j] != t:
                    v[j] *= decay[t-last[j]]
                    last[j] = t
                    touched[m] = j
                    m += 1
                    impulse[j] = 0.
                impulse[j] += gain*weights[e]
        size = 0
        for z in range(m):
            j = touched[z]
            v[j] += impulse[j]
            if v[j] >= threshold[j]:
                count[j] += 1
                if probe[j]:
                    trace[t] += 1
                v[j] = 0.
                ready[j] = t+refractory
                ring[slot,size] = j
                size += 1
        while k < len(times) and times[k] == t:
            i = drive[k]
            count[i] += 1
            ring[slot,size] = i
            size += 1
            k += 1
        sizes[slot] = size
    return count, used, trace
