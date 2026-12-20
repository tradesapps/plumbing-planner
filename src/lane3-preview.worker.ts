import { runLane3Preview } from "./lane3-preview";
import type { JobInput } from "./job";

interface SearchRequest {
  id: number;
  job: JobInput;
  maxBoxes: number;
}

self.onmessage = (event: MessageEvent<SearchRequest>) => {
  const { id, job, maxBoxes } = event.data;
  try {
    const result = runLane3Preview(job, { maxBoxes });
    self.postMessage({ id, ok: true, result });
  } catch (error) {
    self.postMessage({
      id,
      ok: false,
      error: error instanceof Error ? error.message : "Lane 3 preview failed",
    });
  }
};
