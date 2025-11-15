import { useEffect, useMemo } from "react";
import Swal from "sweetalert2";
import { initWebSocketLibs } from "../../utils/websocket";

let stompClient: any = null;

interface WebSocketNotificationProps {
  userId?: number | null;
  topic: string; // e.g., "/topic/doctor/{userId}" or "/topic/reception"
  userType: "doctor" | "receptionist" | "admin";
}

export default function WebSocketNotification({ userId, topic, userType }: WebSocketNotificationProps) {
  // Lấy userId từ localStorage nếu không được truyền vào
  const finalUserId = useMemo(() => {
    if (userId !== undefined) return userId;
    try {
      const u = JSON.parse(localStorage.getItem("user") || "{}");
      return u?.id || null;
    } catch {
      return null;
    }
  }, [userId]);

  // Xây dựng topic path
  const topicPath = useMemo(() => {
    if (topic.includes("{userId}") || topic.includes("${userId}")) {
      if (!finalUserId) return null;
      return topic.replace("{userId}", String(finalUserId)).replace("${userId}", String(finalUserId));
    }
    return topic;
  }, [topic, finalUserId]);

  useEffect(() => {
    // Nếu cần userId nhưng không có, không kết nối
    if (topicPath === null) {
      console.warn(`⚠️ ${userType} ID not found, cannot connect to WebSocket`);
      return;
    }

    // Dynamic import để tránh lỗi với Vite
    const initWebSocket = async () => {
      try {
        const { SockJS, Stomp } = await initWebSocketLibs();
        const { over } = Stomp;
        
        // Sử dụng URL từ env hoặc default
        const wsUrl = import.meta.env.VITE_WS_URL || "http://localhost:8080/ws";
        console.log(`🔌 [${userType}] Connecting to WebSocket:`, wsUrl);
        
        const socket = new SockJS(wsUrl);
        stompClient = over(socket);

        // Set debug để xem chi tiết connection (có thể tắt trong production)
        if (import.meta.env.DEV) {
          stompClient.debug = (str: string) => {
            console.log(`🔌 [${userType}] STOMP:`, str);
          };
        }

        stompClient.connect(
          {},
          () => {
            console.log(`✅ [${userType}] Connected to WebSocket, subscribing to:`, topicPath);

            // Subscribe to notifications
            stompClient.subscribe(topicPath, (message: any) => {
              if (message.body) {
                try {
                  const data = JSON.parse(message.body);
                  Swal.fire({
                    title: data.title || "📢 Thông báo mới",
                    text: data.message || message.body,
                    icon: data.icon || "info",
                    timer: data.timer || 5000,
                    showConfirmButton: true,
                    confirmButtonText: "Đã hiểu",
                  });
                } catch {
                  // Nếu không phải JSON, hiển thị trực tiếp
                  Swal.fire({
                    title: "📢 Thông báo mới",
                    text: message.body,
                    icon: "info",
                    timer: 5000,
                    showConfirmButton: true,
                    confirmButtonText: "Đã hiểu",
                  });
                }
              }
            });
          },
          (error: any) => {
            console.error(`❌ [${userType}] WebSocket connection error:`, error);
            // Retry connection after 3 seconds
            setTimeout(() => {
              console.log(`🔄 [${userType}] Retrying WebSocket connection...`);
              initWebSocket();
            }, 3000);
          }
        );

        // Handle socket errors
        socket.onerror = (error: any) => {
          console.error(`❌ [${userType}] SockJS error:`, error);
        };

        socket.onclose = (event: any) => {
          console.warn(`⚠️ [${userType}] WebSocket closed:`, event);
          if (event.code !== 1000) {
            // Not a normal closure, retry
            setTimeout(() => {
              console.log(`🔄 [${userType}] Retrying WebSocket connection after close...`);
              initWebSocket();
            }, 3000);
          }
        };
      } catch (error) {
        console.error(`❌ [${userType}] Failed to initialize WebSocket:`, error);
      }
    };

    initWebSocket();

    return () => {
      if (stompClient) {
        stompClient.disconnect();
        console.log(`🔌 [${userType}] Disconnected from WebSocket`);
        stompClient = null;
      }
    };
  }, [topicPath, userType]);

  // Component này không render gì, chỉ xử lý WebSocket
  return null;
}

