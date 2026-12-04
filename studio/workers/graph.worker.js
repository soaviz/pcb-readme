// Runs the force layout off the main thread. The result is discarded by the scene if the board or scene has
// changed in the meantime (job id).
import { forceLayout } from '../../src/intelligence/topology.js';
self.onmessage = (e) => {
  const { job, nodes, edges, seed, iterations } = e.data;
  const r = forceLayout(nodes, edges, { seed, iterations });
  self.postMessage({ job, x: r.x, y: r.y }, [r.x.buffer, r.y.buffer]);
};
