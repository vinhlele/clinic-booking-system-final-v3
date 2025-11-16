// Wrapper để xử lý WebSocket libraries với Vite
let SockJS: any = null;
let Stomp: any = null;

export async function initWebSocketLibs() {
  if (SockJS && Stomp) {
    return { SockJS, Stomp };
  }

  try {
    // Dynamic import với @vite-ignore để bỏ qua type checking
    const SockJSModule = await import(/* @vite-ignore */ "sockjs-client");
    const StompModule = await import(/* @vite-ignore */ "stompjs");

    // Xử lý cả CommonJS và ES modules
    SockJS = SockJSModule.default || SockJSModule;
    Stomp = StompModule;

    if (!SockJS || !Stomp) {
      throw new Error("Failed to load WebSocket libraries");
    }

    return { SockJS, Stomp };
  } catch (error) {
    console.error("Failed to load WebSocket libraries:", error);
    throw error;
  }
}

