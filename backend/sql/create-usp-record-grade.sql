/*
    Student Management System
    Creates usp_RecordGrade if it does not already exist.

    This procedure was referenced by the application design but was
    missing from the live database. It does not alter table structures.
*/

IF OBJECT_ID(N'dbo.usp_RecordGrade', N'P') IS NULL
BEGIN
    EXEC(N'
    CREATE PROCEDURE dbo.usp_RecordGrade
        @EnrolmentID INT,
        @AssessmentID INT,
        @MarksObtained DECIMAL(8, 2),
        @GradedBy INT = NULL,
        @Comments NVARCHAR(500) = NULL
    AS
    BEGIN
        SET NOCOUNT ON;
        SET XACT_ABORT ON;

        DECLARE
            @CourseID INT,
            @AssessmentCourseID INT,
            @MaxMarks DECIMAL(8, 2);

        IF @EnrolmentID IS NULL OR @AssessmentID IS NULL OR @MarksObtained IS NULL
            THROW 50010, ''Enrolment, assessment and marks are required.'', 1;

        IF @MarksObtained < 0
            THROW 50011, ''Marks obtained cannot be negative.'', 1;

        SELECT @CourseID = CourseID
        FROM Enrolments
        WHERE EnrolmentID = @EnrolmentID
          AND Status = ''Active'';

        IF @CourseID IS NULL
            THROW 50012, ''Active enrolment not found.'', 1;

        SELECT
            @AssessmentCourseID = CourseID,
            @MaxMarks = MaxMarks
        FROM Assessments
        WHERE AssessmentID = @AssessmentID;

        IF @AssessmentCourseID IS NULL
            THROW 50013, ''Assessment not found.'', 1;

        IF @AssessmentCourseID <> @CourseID
            THROW 50014, ''Assessment does not belong to the enrolled course.'', 1;

        IF @MarksObtained > @MaxMarks
            THROW 50015, ''Marks obtained cannot exceed the assessment maximum.'', 1;

        IF @GradedBy IS NOT NULL AND NOT EXISTS (
            SELECT 1 FROM Lecturers WHERE LecturerID = @GradedBy AND IsActive = 1
        )
            THROW 50016, ''GradedBy lecturer not found or inactive.'', 1;

        IF EXISTS (
            SELECT 1
            FROM Grades
            WHERE EnrolmentID = @EnrolmentID
              AND AssessmentID = @AssessmentID
        )
            THROW 50017, ''A grade already exists for this enrolment and assessment.'', 1;

        BEGIN TRANSACTION;

        INSERT INTO Grades (
            EnrolmentID,
            AssessmentID,
            MarksObtained,
            GradedBy,
            Comments
        )
        VALUES (
            @EnrolmentID,
            @AssessmentID,
            @MarksObtained,
            @GradedBy,
            @Comments
        );

        COMMIT TRANSACTION;

        SELECT
            ''SUCCESS'' AS Result,
            SCOPE_IDENTITY() AS GradeID;
    END
    ');

    PRINT 'usp_RecordGrade created successfully.';
END
ELSE
BEGIN
    PRINT 'usp_RecordGrade already exists. No changes were made.';
END
GO
