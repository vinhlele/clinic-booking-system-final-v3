package com.nano.clinicbooking.service.pdf;

import com.itextpdf.text.DocumentException;
import com.itextpdf.text.pdf.BaseFont;
import com.nano.clinicbooking.dto.response.AllDoctorsClinicalHistoryResponse;
import com.nano.clinicbooking.dto.response.DoctorClinicalHistoryResponse;
import com.nano.clinicbooking.dto.response.SpecialtyClinicalHistoryResponse;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.core.io.ClassPathResource;
import org.springframework.core.io.Resource;
import org.springframework.stereotype.Service;
import org.thymeleaf.TemplateEngine;
import org.thymeleaf.context.Context;
import org.xhtmlrenderer.pdf.ITextRenderer;
import org.xhtmlrenderer.pdf.ITextFontResolver;

import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.time.LocalDate;
import java.time.format.DateTimeFormatter;
import java.util.Locale;

@Service
@RequiredArgsConstructor
@Slf4j
public class PdfExportService {

    private final TemplateEngine templateEngine;
    
    @Value("${clinic.name:CS KCB CLINIC BOOKING}")
    private String clinicName;
    
    @Value("${clinic.location:Đà Nẵng}")
    private String location;

    /**
     * Generate PDF for Overview (All Doctors Clinical History)
     */
    public byte[] generateOverviewPdf(AllDoctorsClinicalHistoryResponse data, String createdBy) throws IOException {
        Context context = new Context(Locale.getDefault());
        
        // Calculate totals
        long totalConsultations = data.getItems().stream()
                .mapToLong(item -> item.getTotalConsultations() != null ? item.getTotalConsultations() : 0L)
                .sum();
        long totalUniquePatients = data.getItems().stream()
                .mapToLong(item -> item.getUniquePatients() != null ? item.getUniquePatients() : 0L)
                .sum();
        long totalNewPatients = data.getItems().stream()
                .mapToLong(item -> item.getNewPatientsCount() != null ? item.getNewPatientsCount() : 0L)
                .sum();
        long totalGroupPatients = data.getItems().stream()
                .mapToLong(item -> item.getGroupPatientsCount() != null ? item.getGroupPatientsCount() : 0L)
                .sum();
        
        // Set report date (current date)
        LocalDate now = LocalDate.now();
        
        context.setVariable("data", data);
        context.setVariable("totalConsultations", totalConsultations);
        context.setVariable("totalUniquePatients", totalUniquePatients);
        context.setVariable("totalNewPatients", totalNewPatients);
        context.setVariable("totalGroupPatients", totalGroupPatients);
        context.setVariable("totalDoctors", data.getItems().size());
        context.setVariable("periodLabel", formatPeriod(data.getPeriodType(), data.getYear(), data.getQuarter(), null));
        context.setVariable("dateFormatter", DateTimeFormatter.ofPattern("dd/MM/yyyy"));
        context.setVariable("clinicName", clinicName);
        context.setVariable("location", location);
        context.setVariable("reportDay", now.getDayOfMonth());
        context.setVariable("reportMonth", now.getMonthValue());
        context.setVariable("reportYear", now.getYear());
        context.setVariable("createdBy", createdBy != null ? createdBy : "Admin");

        try {
            String html = templateEngine.process("pdf/clinical-history-overview", context);
            return htmlToPdf(html);
        } catch (Exception e) {
            log.error("Error generating overview PDF", e);
            throw new IOException("Error generating PDF: " + e.getMessage(), e);
        }
    }

    /**
     * Generate PDF for Specialty Clinical History
     */
    public byte[] generateSpecialtyPdf(SpecialtyClinicalHistoryResponse data, String createdBy) throws IOException {
        Context context = new Context(Locale.getDefault());
        
        // Set report date (current date)
        LocalDate now = LocalDate.now();
        
        context.setVariable("data", data);
        context.setVariable("periodLabel", formatPeriod(data.getPeriodType(), data.getYear(), data.getQuarter(), null));
        context.setVariable("dateFormatter", DateTimeFormatter.ofPattern("dd/MM/yyyy"));
        context.setVariable("clinicName", clinicName);
        context.setVariable("location", location);
        context.setVariable("reportDay", now.getDayOfMonth());
        context.setVariable("reportMonth", now.getMonthValue());
        context.setVariable("reportYear", now.getYear());
        context.setVariable("createdBy", createdBy != null ? createdBy : "Admin");

        String html = templateEngine.process("pdf/clinical-history-specialty", context);
        return htmlToPdf(html);
    }

    /**
     * Generate PDF for Doctor Clinical History
     */
    public byte[] generateDoctorPdf(DoctorClinicalHistoryResponse data, String createdBy) throws IOException {
        Context context = new Context(Locale.getDefault());
        
        // Set report date (current date)
        LocalDate now = LocalDate.now();
        
        context.setVariable("data", data);
        context.setVariable("periodLabel", formatPeriod(data.getPeriodType(), data.getYear(), data.getQuarter(), data.getMonth()));
        context.setVariable("dateFormatter", DateTimeFormatter.ofPattern("dd/MM/yyyy"));
        context.setVariable("clinicName", clinicName);
        context.setVariable("location", location);
        context.setVariable("reportDay", now.getDayOfMonth());
        context.setVariable("reportMonth", now.getMonthValue());
        context.setVariable("reportYear", now.getYear());
        context.setVariable("createdBy", createdBy != null ? createdBy : "Admin");

        String html = templateEngine.process("pdf/clinical-history-doctor", context);
        return htmlToPdf(html);
    }

    /**
     * Convert HTML to PDF using Flying Saucer
     * Note: Supports Vietnamese characters with Times New Roman font
     */
    private byte[] htmlToPdf(String html) throws IOException {
        ByteArrayOutputStream outputStream = new ByteArrayOutputStream();
        
        ITextRenderer renderer = new ITextRenderer();
        
        // Add fonts that support Vietnamese characters
        addVietnameseFonts(renderer);
        
        try {
            renderer.setDocumentFromString(html);
            renderer.layout();
            renderer.createPDF(outputStream);
        } catch (DocumentException e) {
            log.error("Error creating PDF", e);
            throw new IOException("Error generating PDF: " + e.getMessage(), e);
        } catch (RuntimeException e) {
            log.error("Runtime error during PDF creation", e);
            throw new IOException("Error generating PDF: " + e.getMessage(), e);
        }
        
        return outputStream.toByteArray();
    }
    
    /**
     * Add fonts that support Vietnamese characters (Times New Roman and fallback fonts)
     */
    private void addVietnameseFonts(ITextRenderer renderer) {
        ITextFontResolver fontResolver = renderer.getFontResolver();
        
        try {
            // Try to add Times New Roman from system fonts or classpath
            // Method 1: Try to load from classpath (if font file is included)
            try {
                Resource fontResource = new ClassPathResource("fonts/times.ttf");
                if (fontResource.exists()) {
                    fontResolver.addFont(
                        fontResource.getURL().toString(),
                        BaseFont.IDENTITY_H,
                        BaseFont.EMBEDDED,
                        "Times New Roman"
                    );
                    log.info("Loaded Times New Roman from classpath");
                    return;
                }
            } catch (Exception e) {
                log.debug("Could not load Times New Roman from classpath: {}", e.getMessage());
            }
            
            // Method 2: Try to use system font (Windows path)
            String[] systemFontPaths = {
                "C:/Windows/Fonts/times.ttf",
                "C:/Windows/Fonts/timesi.ttf",
                "C:/Windows/Fonts/timesbd.ttf",
                "C:/Windows/Fonts/timesbi.ttf"
            };
            
            boolean fontAdded = false;
            for (String fontPath : systemFontPaths) {
                try {
                    java.io.File fontFile = new java.io.File(fontPath);
                    if (fontFile.exists()) {
                        fontResolver.addFont(
                            fontFile.getAbsolutePath(),
                            BaseFont.IDENTITY_H,
                            BaseFont.EMBEDDED,
                            "Times New Roman"
                        );
                        fontAdded = true;
                        log.info("Loaded Times New Roman from system: {}", fontPath);
                        break;
                    }
                } catch (Exception e) {
                    log.debug("Could not load font from {}: {}", fontPath, e.getMessage());
                }
            }
            
            // Method 3: Fallback to Times-Roman with Unicode support
            if (!fontAdded) {
                try {
                    // Use built-in Times-Roman with Unicode encoding
                    fontResolver.addFont(
                        BaseFont.TIMES_ROMAN,
                        BaseFont.IDENTITY_H,
                        BaseFont.EMBEDDED,
                        "Times New Roman"
                    );
                    log.info("Using built-in Times-Roman with Unicode encoding");
                } catch (Exception e) {
                    log.warn("Could not add Times New Roman font, Vietnamese characters may not display correctly: {}", e.getMessage());
                }
            }
            
            // Also add bold, italic, and bold-italic variants
            addFontVariant(fontResolver, "Times New Roman", "Bold", systemFontPaths[2], BaseFont.TIMES_BOLD);
            addFontVariant(fontResolver, "Times New Roman", "Italic", systemFontPaths[1], BaseFont.TIMES_ITALIC);
            addFontVariant(fontResolver, "Times New Roman", "Bold Italic", systemFontPaths[3], BaseFont.TIMES_BOLDITALIC);
            
        } catch (Exception e) {
            log.error("Error adding Vietnamese fonts", e);
        }
    }
    
    /**
     * Helper method to add font variants (bold, italic, etc.)
     */
    private void addFontVariant(ITextFontResolver fontResolver, String baseFontName, String variant, String systemPath, String fallbackBaseFont) {
        try {
            java.io.File fontFile = new java.io.File(systemPath);
            if (fontFile.exists()) {
                fontResolver.addFont(
                    fontFile.getAbsolutePath(),
                    BaseFont.IDENTITY_H,
                    BaseFont.EMBEDDED,
                    baseFontName + "-" + variant
                );
            } else {
                // Fallback to built-in font
                fontResolver.addFont(
                    fallbackBaseFont,
                    BaseFont.IDENTITY_H,
                    BaseFont.EMBEDDED,
                    baseFontName + "-" + variant
                );
            }
        } catch (Exception e) {
            log.debug("Could not add font variant {}: {}", variant, e.getMessage());
        }
    }

    /**
     * Format period label
     */
    private String formatPeriod(String periodType, Integer year, Integer quarter, Integer month) {
        if ("YEAR".equals(periodType)) {
            return "Năm " + year;
        } else if ("QUARTER".equals(periodType) && quarter != null) {
            return "Quý " + quarter + "/" + year;
        } else if ("MONTH".equals(periodType) && month != null) {
            return "Tháng " + month + "/" + year;
        }
        return year.toString();
    }
}

