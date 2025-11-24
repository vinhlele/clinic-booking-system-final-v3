package com.nano.clinicbooking.utils;

import com.nano.clinicbooking.dto.response.groupheath.GroupHealthMemberInfo;
import org.apache.poi.hssf.usermodel.HSSFWorkbook;     // .xls
import org.apache.poi.ss.usermodel.*;
import org.apache.poi.xssf.usermodel.XSSFWorkbook;     // .xlsx

import java.io.*;
import java.nio.charset.StandardCharsets;
import java.nio.file.*;
import java.util.*;

public class ExcelParser {

    public static List<GroupHealthMemberInfo> parseMembers(String filePath) throws IOException {
        Path p = Paths.get(filePath);
        if (!Files.exists(p) || Files.size(p) == 0) {
            throw new IllegalArgumentException("Excel file not found or empty: " + filePath);
        }

        // đọc toàn bộ bytes -> dùng lại nhiều lần cho từng branch
        byte[] data = Files.readAllBytes(p);
        String lower = filePath.toLowerCase();

        // 1) .xlsx? (zip signature 'PK')
        if (looksZip(data)) {
            try (InputStream in = new ByteArrayInputStream(data);
                 Workbook wb = new XSSFWorkbook(in)) {
                return readSheetToMembers(wb.getSheetAt(0));
            } catch (Exception ignore) {
                // fallthrough
            }
        }

        // 2) .xls?
        if (lower.endsWith(".xls")) {
            try (InputStream in = new ByteArrayInputStream(data);
                 Workbook wb = new HSSFWorkbook(in)) {
                return readSheetToMembers(wb.getSheetAt(0));
            } catch (Exception ignore) {
                // fallthrough
            }
        }

        // 3) CSV fallback (kể cả khi đuôi không phải .csv)
        return parseCsvMembers(data);
    }

    private static boolean looksZip(byte[] data) {
        return data != null && data.length >= 2 && data[0] == 'P' && data[1] == 'K';
    }

    private static List<GroupHealthMemberInfo> readSheetToMembers(Sheet sheet) {
        List<GroupHealthMemberInfo> out = new ArrayList<>();
        if (sheet == null) return out;

        DataFormatter fmt = new DataFormatter();
        boolean headerDetected = false;

        int rowIdx = 0;
        for (Row row : sheet) {
            String c0 = getCellString(row, 0, fmt);
            String c1 = getCellString(row, 1, fmt);
            String c2 = getCellString(row, 2, fmt);
            String c3 = getCellString(row, 3, fmt); // Năm sinh
            String c4 = getCellString(row, 4, fmt); // Giới tính

            if (rowIdx == 0) {
                headerDetected = looksLikeHeader(c0, c1, c2);
                if (headerDetected) { rowIdx++; continue; }
            }

            if (isBlank(c0) && isBlank(c1) && isBlank(c2)) { rowIdx++; continue; }
            
            // Parse năm sinh
            Integer birthYear = null;
            if (!isBlank(c3)) {
                try {
                    birthYear = Integer.parseInt(c3.trim());
                } catch (NumberFormatException e) {
                    // Ignore invalid year
                }
            }
            
            // Parse giới tính (normalize)
            String gender = normalizeGender(c4);
            
            out.add(new GroupHealthMemberInfo(
                nullToEmpty(c0), 
                nullToEmpty(c1), 
                nullToEmpty(c2),
                birthYear,
                gender
            ));
            rowIdx++;
        }
        return out;
    }
    
    /**
     * Normalize gender string to standard format (MALE, FEMALE, OTHER)
     */
    private static String normalizeGender(String gender) {
        if (isBlank(gender)) return null;
        String normalized = gender.trim().toUpperCase();
        if (normalized.contains("NAM") || normalized.equals("M") || normalized.equals("MALE")) {
            return "MALE";
        } else if (normalized.contains("NỮ") || normalized.contains("NU") || normalized.equals("F") || normalized.equals("FEMALE")) {
            return "FEMALE";
        } else if (normalized.contains("KHÁC") || normalized.contains("KHAC") || normalized.equals("O") || normalized.equals("OTHER")) {
            return "OTHER";
        }
        return normalized; // Return as-is if not recognized
    }

    private static String getCellString(Row row, int idx, DataFormatter fmt) {
        if (row == null) return null;
        Cell cell = row.getCell(idx, Row.MissingCellPolicy.RETURN_BLANK_AS_NULL);
        if (cell == null) return null;
        String s = fmt.formatCellValue(cell);
        return s != null ? s.trim() : null;
    }

    private static boolean looksLikeHeader(String c0, String c1, String c2) {
        return contains(c0, "name") || contains(c1, "email") || contains(c2, "phone");
    }

    private static boolean contains(String s, String needle) {
        return s != null && s.toLowerCase().contains(needle);
    }

    private static boolean isBlank(String s) {
        return s == null || s.isBlank();
    }

    private static String nullToEmpty(String s) {
        return s == null ? "" : s;
    }

    private static List<GroupHealthMemberInfo> parseCsvMembers(byte[] data) throws IOException {
        List<GroupHealthMemberInfo> out = new ArrayList<>();
        try (BufferedReader br = new BufferedReader(
                new InputStreamReader(new ByteArrayInputStream(data), StandardCharsets.UTF_8))) {
            String line;
            boolean first = true;
            while ((line = br.readLine()) != null) {
                String[] arr = splitCsvLine(line);
                String c0 = arr.length > 0 ? arr[0].trim() : "";
                String c1 = arr.length > 1 ? arr[1].trim() : "";
                String c2 = arr.length > 2 ? arr[2].trim() : "";
                String c3 = arr.length > 3 ? arr[3].trim() : ""; // Năm sinh
                String c4 = arr.length > 4 ? arr[4].trim() : ""; // Giới tính

                if (first) {
                    first = false;
                    if (looksLikeHeader(c0, c1, c2)) continue;
                }
                if (isBlank(c0) && isBlank(c1) && isBlank(c2)) continue;

                // Parse năm sinh
                Integer birthYear = null;
                if (!isBlank(c3)) {
                    try {
                        birthYear = Integer.parseInt(c3);
                    } catch (NumberFormatException e) {
                        // Ignore invalid year
                    }
                }
                
                // Parse giới tính
                String gender = normalizeGender(c4);

                out.add(new GroupHealthMemberInfo(c0, c1, c2, birthYear, gender));
            }
        }
        return out;
    }

    // tách CSV cơ bản, hỗ trợ dấu phẩy trong dấu "
    private static String[] splitCsvLine(String line) {
        if (line == null) return new String[0];
        List<String> parts = new ArrayList<>();
        StringBuilder cur = new StringBuilder();
        boolean inQuote = false;

        for (int i = 0; i < line.length(); i++) {
            char ch = line.charAt(i);
            if (ch == '"') {
                if (inQuote && i + 1 < line.length() && line.charAt(i + 1) == '"') {
                    cur.append('"'); i++;
                } else {
                    inQuote = !inQuote;
                }
            } else if (ch == ',' && !inQuote) {
                parts.add(cur.toString());
                cur.setLength(0);
            } else {
                cur.append(ch);
            }
        }
        parts.add(cur.toString());
        return parts.toArray(new String[0]);
    }
}
