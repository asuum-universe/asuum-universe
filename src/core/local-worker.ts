/**
 * webllm-worker.ts — WebLLM yahan chalta hai, main thread se BAAHAR.
 * Isse UI animations/typing freeze nahi hote (2-thread device pe critical).
 */
import { WebWorkerMLCEngineHandler } from '@mlc-ai/web-llm';

const handler = new WebWorkerMLCEngineHandler();

const scope = self as unknown as {
  onmessage: ((msg: MessageEvent) => void) | null;
};

scope.onmessage = (msg: MessageEvent): void => {
  handler.onmessage(msg);
};