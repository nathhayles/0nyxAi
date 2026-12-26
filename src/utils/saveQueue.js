// One save at a time. A save asked for while one is running is not dropped:
// `run` is called again when it finishes, so the newest content is sent.
export function createSaveQueue(run) {
  let running = null;
  let again = false;
  return function save() {
    if (running) {
      again = true;
      return running;
    }
    running = (async () => {
      try {
        do {
          again = false;
          await run();
          // Let the editor re-render before reading its content again.
          if (again) await new Promise((resolve) => setTimeout(resolve, 0));
        } while (again);
      } finally {
        running = null;
      }
    })();
    return running;
  };
}
