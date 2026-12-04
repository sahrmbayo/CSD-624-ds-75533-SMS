/**
 * AcademicYears.YearCode uses short codes like "2024/25" (CHAR(9), space-padded).
 * Enrolments.AcademicYear / usp_EnrolStudent use full codes like "2024/2025".
 * These helpers normalise between the two formats without changing stored rows.
 */

function expandYearCode(yearCode) {
    if (yearCode === undefined || yearCode === null) {
        return '';
    }

    const trimmed = String(yearCode).trim();

    if (/^\d{4}\/\d{4}$/.test(trimmed)) {
        return trimmed;
    }

    const shortMatch = trimmed.match(/^(\d{4})\/(\d{2})$/);
    if (shortMatch) {
        const startYear = Number(shortMatch[1]);
        const endYear = Math.floor(startYear / 100) * 100 + Number(shortMatch[2]);
        return `${startYear}/${endYear}`;
    }

    return trimmed;
}

function shortenYearCode(yearCode) {
    if (yearCode === undefined || yearCode === null) {
        return '';
    }

    const trimmed = String(yearCode).trim();
    const fullMatch = trimmed.match(/^(\d{4})\/(\d{4})$/);
    if (fullMatch) {
        return `${fullMatch[1]}/${fullMatch[2].slice(-2)}`;
    }

    return trimmed;
}

module.exports = {
    expandYearCode,
    shortenYearCode
};
