export interface SSEEvent {
  event?: string;
  id?: string;
  data: string;
}

/**
 * Parses a Server-Sent Events (SSE) ReadableStream<Uint8Array> into structured events.
 */
export async function* parseSSEStream(stream: ReadableStream<Uint8Array>): AsyncIterable<SSEEvent> {
  const reader = stream.getReader();
  const decoder = new TextDecoder();
  let buffer = '';
  let eventName: string | undefined;
  let eventId: string | undefined;
  let dataLines: string[] = [];

  const flush = (): SSEEvent | null => {
    if (dataLines.length === 0) {
      eventName = undefined;
      eventId = undefined;
      return null;
    }
    const evt: SSEEvent = {
      ...(eventName ? { event: eventName } : {}),
      ...(eventId ? { id: eventId } : {}),
      data: dataLines.join('\n'),
    };
    eventName = undefined;
    eventId = undefined;
    dataLines = [];
    return evt;
  };

  try {
    while (true) {
      const { value, done } = await reader.read();
      if (done) break;
      buffer += decoder.decode(value, { stream: true });

      let newlineIndex: number;
      while ((newlineIndex = buffer.indexOf('\n')) !== -1) {
        const line = buffer.slice(0, newlineIndex).replace(/\r$/, '');
        buffer = buffer.slice(newlineIndex + 1);

        if (line === '') {
          const evt = flush();
          if (evt) yield evt;
          continue;
        }
        if (line.startsWith(':')) continue;
        if (line.startsWith('data:')) {
          dataLines.push(line.slice(5).trimStart());
        } else if (line.startsWith('event:')) {
          eventName = line.slice(6).trim();
        } else if (line.startsWith('id:')) {
          eventId = line.slice(3).trim();
        }
      }
    }

    buffer += decoder.decode();
    if (buffer.trim()) {
      for (const line of buffer.split(/\r?\n/)) {
        if (line.startsWith('data:')) {
          dataLines.push(line.slice(5).trimStart());
        }
      }
    }
    const finalEvt = flush();
    if (finalEvt) yield finalEvt;
  } finally {
    reader.releaseLock();
  }
}
