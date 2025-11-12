package com.nano.clinicbooking.service.chat;

import com.nano.clinicbooking.dto.response.DoctorShiftDto;
import com.nano.clinicbooking.dto.response.ShiftSlotDto;
import com.nano.clinicbooking.service.doctorshift.DoctorShiftService;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.stereotype.Service;

import java.time.LocalDate;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.List;

@Service
@RequiredArgsConstructor
@Slf4j
public class TodayShiftsAnswerer {

    private final DoctorShiftService doctorShiftService;

    /**
     * Nhận biết câu hỏi “hôm nay có những ca khám nào” (có thể mở rộng thêm keyword)
     */
    public boolean supports(String q) {
        if (q == null) return false;
        String s = q.toLowerCase();
        return s.contains("hôm nay") && (s.contains("ca khám") || s.contains("lịch khám") || s.contains("khám"));
    }

    /**
     * Trả lời danh sách ca khám hôm nay dưới dạng text/markdown ngắn gọn
     */
    public String answer(String q) {
        LocalDate today = LocalDate.now();
        List<DoctorShiftDto> raw = doctorShiftService.getAllShiftsByDate(today);
        return render(raw, today);
    }

    private String render(List<DoctorShiftDto> items, LocalDate today) {
        if (items == null || items.isEmpty()) {
            return "Hôm nay (" + today + ") chưa có ca khám nào được lên lịch.";
        }

        // 💡 Quan trọng: copy sang danh sách MUTABLE rồi mới sort
        List<DoctorShiftDto> list = new ArrayList<>(items);
        list.sort(
                Comparator
                        .comparing(DoctorShiftDto::getDate, Comparator.nullsLast(Comparator.naturalOrder()))
                        .thenComparing(DoctorShiftDto::getStartTime, Comparator.nullsLast(Comparator.naturalOrder()))
                        .thenComparing(DoctorShiftDto::getDoctorName, Comparator.nullsLast(Comparator.naturalOrder()))
        );

        StringBuilder sb = new StringBuilder();
        sb.append("📅 **Lịch khám hôm nay (").append(today).append(")**\n\n");

        for (DoctorShiftDto d : list) {
            sb.append("— Bác sĩ: **").append(d.getDoctorName()).append("**  \n")
                    .append("Ca: ").append(d.getShift()).append(" (")
                    .append(String.valueOf(d.getStartTime())).append("–")
                    .append(String.valueOf(d.getEndTime())).append(")  \n");

            // Slots: cũng copy ra danh sách mutable trước khi sắp xếp
            List<ShiftSlotDto> slots = d.getSlots() == null ? List.of() : new ArrayList<>(d.getSlots());
            slots.sort(Comparator.comparing(ShiftSlotDto::getStartTime, Comparator.nullsLast(Comparator.naturalOrder())));

            if (slots.isEmpty()) {
                sb.append("• Chưa sinh slot.").append("\n\n");
                continue;
            }

            int booked = (int) slots.stream().filter(s -> s.getAppointment() != null).count();
            sb.append("• Slots: ").append(slots.size())
                    .append("\n ");

            // Liệt kê gọn 3 slot đầu (tuỳ bạn); hoặc bỏ giới hạn nếu muốn
            int limit = Math.min(3, slots.size());
            for (ShiftSlotDto s : slots) {
                sb.append("   - ")
                        .append(String.valueOf(s.getStartTime()))
                        .append("–")
                        .append(String.valueOf(s.getEndTime()))
                        .append("\n");
            }
            sb.append("\n");
        }

        return sb.toString().trim();
    }
}
