package com.swift.modules.analytics.service;

import org.springframework.web.servlet.mvc.method.annotation.StreamingResponseBody;

import java.io.OutputStream;
import java.time.LocalDate;

public interface CsvExportService {

    record PreparedCsvExport(StreamingResponseBody body, int rowCount, boolean truncated) {}

    StreamingResponseBody exportAccountingCsv(String period, LocalDate startDate, LocalDate endDate);

    PreparedCsvExport prepareAccountingCsv(String period, LocalDate startDate, LocalDate endDate, int maxRows);

    StreamingResponseBody streamBenchmarkRows(int rowCount);

    String generateFilename(LocalDate date);

    void writeCsvToStream(String period, LocalDate startDate, LocalDate endDate, OutputStream outputStream) throws java.io.IOException;
}
