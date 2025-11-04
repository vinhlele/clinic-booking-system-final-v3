package com.nano.clinicbooking.service.email;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.nano.clinicbooking.model.User;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Service;

import java.net.URI;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.time.Duration;

@Service
public class GeminiEmailContentService {

    @Value("${gemini.api.key}")
    private String apiKey;

    // Cho phép cấu hình, nhưng sẽ fallback nếu 404
    @Value("${gemini.model:gemini-2.5-flash}")
    private String model;

    @Value("${gemini.api.base:https://generativelanguage.googleapis.com/v1beta}")
    private String apiBase;

    @Value("${gemini.timeout.ms:10000}")
    private int timeoutMs;

    // 👇 Tham số hoá tên phòng khám & URL đăng nhập để CTA trỏ đúng nơi
    @Value("${clinic.name:ClinicBooking}")
    private String clinicName;

    @Value("${app.login.url:https://app.clinicbooking.example/login}")
    private String loginUrl;

    private final ObjectMapper mapper = new ObjectMapper();
    private final HttpClient http = HttpClient.newBuilder()
            .version(HttpClient.Version.HTTP_2)
            .connectTimeout(Duration.ofSeconds(15))
            .build();

    private String endpointFor(String mdl) {
        String base = apiBase == null ? "" : apiBase.replaceAll("/+$", "");
        String m = (mdl == null ? "" : mdl.trim());
        return String.format("%s/models/%s:generateContent?key=%s", base, m, apiKey);
    }

    public String generateRegisterSuccessEmail(User user) {
        // ✨ Prompt mới: yêu cầu bố cục, giọng điệu, CTA, preheader, HTML <div> duy nhất, inline style
        final String prompt = """
                         Bạn là trợ lý soạn email cho phòng khám "%s".
                Hãy viết NỘI DUNG EMAIL BẰNG TIẾNG VIỆT, ngắn gọn, thân thiện, chuyên nghiệp.
                **YÊU CẦU NGHIÊM NGẶT**:
                - TRẢ VỀ CHỈ 1 THẺ <div> duy nhất, KHÔNG thêm <html>, <body>, <style> hay <script>.
                - Dùng inline style đơn giản, tương thích Gmail/Outlook.
                - Có preheader ẩn (trong <div> đầu tiên, font-size nhỏ, màu trong suốt/ẩn).
                - Bố cục: Header (logo/text), lời chào, xác nhận đăng ký thành công, thẻ thông tin tài khoản (email),
                  mục hỗ trợ, lời cảm ơn & chữ ký, footer nhỏ.
                - KHÔNG chèn bất kỳ nút hay liên kết nào.
                
                Ngữ cảnh:
                - Tên phòng khám: %s
                - Người dùng: %s
                - Email đăng nhập: %s
                
                Nội dung cần truyền tải:
                - Chúc mừng đăng ký tài khoản thành công tại %s.
                - Nhắc lại email đăng nhập (không hiển thị mật khẩu).
                - Cung cấp kênh hỗ trợ (để trống nếu không có).
                - Lời cảm ơn và cam kết bảo mật ngắn gọn.(đừng cảm ơn anh chị hãy là khách hàng hay gì đó)
                - không gửi link về mail
                Phong cách ngôn ngữ:
                - dài ,chân thật, rõ ràng, ấm áp. Tránh dài dòng.
                - Tránh ký tự đặc biệt gây lỗi font.
                - không gửi link về mail
                -không đăng nhập hệ thống tại đia chỉ
                
                - bỏ cái chữ ```html và ``` 
                - cho thêm màu mè cho đẹp 
                - vài hình ảnh do AI tạo ra theo chủ đề nếu ko và giới hạn ủa gemini thì ko cần bỏ vào
                Hãy trả về DUY NHẤT 1 THẺ <div> theo yêu cầu ở trên.
                - © 2025 ClinicBooking. Bảo lưu mọi quyền.
                
                """
                .formatted(
                        clinicName,
                        clinicName,
                        user.getFullName(),
                        user.getEmail(),
                        loginUrl,
                        clinicName
                );

        String body = """
                {
                  "contents": [
                    {"role": "user", "parts": [{"text": %s}]}
                  ]
                }
                """.formatted(jsonQuote(prompt));

        String[] candidates = new String[]{
                model,
                "gemini-2.5-flash",
                "gemini-1.5-flash",
                "gemini-2.5-pro"
        };

        for (String mdl : candidates) {
            if (mdl == null || mdl.isBlank()) continue;
            String ep = endpointFor(mdl);
            int maxAttempts = 3;

            for (int attempt = 1; attempt <= maxAttempts; attempt++) {
                try {
                    HttpRequest req = HttpRequest.newBuilder()
                            .uri(URI.create(ep))
                            .timeout(Duration.ofMillis(timeoutMs))
                            .header("Content-Type", "application/json")
                            .POST(HttpRequest.BodyPublishers.ofString(body))
                            .build();

                    HttpResponse<String> resp = http.send(req, HttpResponse.BodyHandlers.ofString());
                    int code = resp.statusCode();

                    if (code == 200) {
                        String html = extractFirstText(resp.body());
                        if (html != null && !html.isBlank()) return html.trim();
                        System.err.println("Gemini returned empty text with model " + mdl + " (attempt " + attempt + ")");
                    } else {
                        System.err.printf("Gemini error (%d) with model %s: %s (attempt %d)%n",
                                code, mdl, resp.body(), attempt);

                        if (code == 404) break; // thử model tiếp theo
                        if (code == 401 || code == 403) return fallbackRegisterSuccess(user); // dừng hẳn

                        // chỉ retry nếu lỗi tạm thời
                        if (!(code == 429 || (code >= 500 && code < 600))) break;
                    }
                } catch (Exception ex) {
                    System.err.printf("Gemini call failed (model %s, attempt %d): %s%n", mdl, attempt, ex.getMessage());
                    if (ex instanceof IllegalArgumentException) break;
                }
            }
        }

        return fallbackRegisterSuccess(user);
    }

    // 🌟 Fallback mới: nội dung hay, có CTA, preheader, card thông tin
    private String fallbackRegisterSuccess(User user) {
        String safeName = user.getFullName() == null ? "" : user.getFullName();
        String safeEmail = user.getEmail() == null ? "" : user.getEmail();

        return """
                 <div style="font-family:Arial,Helvetica,sans-serif; color:#111; line-height:1.6; max-width:640px; margin:0 auto; padding:0;">
                                <!-- preheader (ẩn) -->
                                <div style="display:none; visibility:hidden; opacity:0; height:0; overflow:hidden; color:transparent;">
                                  Hoàn tất đăng ký tài khoản %s.
                                </div>
                
                                <!-- header -->
                                <div style="padding:24px 16px; text-align:center; border-bottom:1px solid #eee;">
                                  <div style="font-size:20px; font-weight:700;">%s</div>
                                  <div style="font-size:12px; color:#666; margin-top:4px;">Chăm sóc tận tâm – Đặt lịch nhanh chóng</div>
                                </div>
                
                                <!-- body -->
                                <div style="padding:24px 16px;">
                                  <h3 style="margin:0 0 8px 0;">Xin chào %s,</h3>
                                  <p style="margin:0 0 16px 0;">
                                    Chúc mừng bạn đã <b>đăng ký tài khoản thành công</b> tại %s.
                                    Bạn đã sẵn sàng sử dụng các dịch vụ của chúng tôi.
                                  </p>
                
                                  <!-- account card -->
                                  <div style="border:1px solid #eee; border-radius:12px; padding:16px; margin:16px 0; background:#fafafa;">
                                    <div style="font-size:14px; color:#555; margin-bottom:8px;">Thông tin tài khoản</div>
                                    <div style="font-size:14px;"><b>Email đăng nhập:</b> %s</div>
                                  </div>
                
                                  <p style="margin:0 0 12px 0; font-size:14px; color:#444;">
                                    Nếu cần hỗ trợ, vui lòng liên hệ bộ phận CSKH. Chúng tôi luôn sẵn sàng giúp bạn.
                                  </p>
                
                                  <p style="margin:12px 0 0 0; font-size:13px; color:#666;">
                                    Nếu bạn không thực hiện đăng ký này, vui lòng bỏ qua email hoặc liên hệ để được hỗ trợ.
                                  </p>
                
                                  <p style="margin:16px 0 0 0;">Trân trọng,<br><b>Đội ngũ %s</b></p>
                                </div>
                
                                <!-- footer -->
                                <div style="border-top:1px solid #eee; padding:16px; text-align:center; font-size:12px; color:#777;">
                                  Đây là email tự động, vui lòng không trả lời trực tiếp.
                                </div>
                              </div>
                """.formatted(
                clinicName,
                clinicName,
                safeName,
                clinicName,
                safeEmail,
                clinicName
        );
    }

    private static String jsonQuote(String s) {
        if (s == null) return "\"\"";
        return "\"" + s.replace("\\", "\\\\")
                .replace("\"", "\\\"")
                .replace("\n", "\\n")
                .replace("\r", "") + "\"";
    }

    // Trích candidates[0].content.parts[*].text
    private String extractFirstText(String json) {
        try {
            JsonNode root = mapper.readTree(json);
            JsonNode candidates = root.path("candidates");
            if (!candidates.isArray() || candidates.isEmpty()) return null;
            JsonNode content = candidates.get(0).path("content");
            JsonNode parts = content.path("parts");
            if (!parts.isArray() || parts.isEmpty()) return null;
            StringBuilder sb = new StringBuilder();
            for (JsonNode p : parts) {
                String t = p.path("text").asText(null);
                if (t != null) sb.append(t);
            }
            return sb.length() == 0 ? null : sb.toString();
        } catch (Exception e) {
            System.err.println("Parse Gemini response failed: " + e.getMessage());
            return null;
        }
    }
}
