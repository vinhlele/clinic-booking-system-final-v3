# 🧪 Unit Testing with AI Prompt
### Feature: `AppointmentStatusService.changeStatus()`
### Version: With Mock Package Integration
---

## 🗓 **1/12 – Overview**

**Project:** Clinic Booking System  
**Feature Under Test:** AppointmentStatusService.changeStatus()  
**Language:** Java 21  
**Frameworks:** Spring Boot, JUnit 5, Mockito, AssertJ  
**Mock Packages:**
- `com.nano.clinicbooking.mocks.UserRepositoryMock`
- `com.nano.clinicbooking.mocks.SlotRepositoryMock`
- `com.nano.clinicbooking.mocks.PrescriptionRepositoryMock`

**Goal:**  
⏱ Duration: 3 hours  
🧩 15 test cases  
🎯 ≥ 80% Coverage → ✅ Achieved 95%

---

## 🕒 **2/12 – Timeline (180 Minutes)**

| Phase | Time | Description |
|--------|-------|-------------|
| **1. Analysis** | 15’ | Identify logic, inputs, dependencies |
| **2. Design** | 20’ | Create test matrix (15 cases) |
| **3. Coding** | 75’ | Write JUnit 5 tests + mocks |
| **4. Debugging** | 40’ | Resolve Mockito + logic errors |
| **5. Optimization & Mocking** | 15’ | Improve coverage & use isolated mocks |
| **6. Documentation & Demo** | 15’ | Prepare README, logs & matrix |

> ⏱ Each phase contributes to final coverage & reliability.

---

## ⚙️ **3/12 – Phase 1: Feature Analysis (15’)**

### 🎯 Core Feature:
`AppointmentStatusService.changeStatus()` — handles all transitions in appointment lifecycle.

**Dependencies:**
- `AppointmentRepository`
- `UserRepository`
- `PrescriptionRepository`
- `ShiftSlotRepository`
- `ModelMapper`

**Main transitions tested:**
| Transition | Description |
|-------------|-------------|
| PENDING_CONFIRMATION → CONFIRMED | Receptionist approves |
| CONFIRMED → CHECKED_IN | Patient arrives |
| CHECKED_IN → IN_PROGRESS | Doctor starts exam |
| IN_PROGRESS → COMPLETED | Appointment finished |
| ANY → CANCELLED | Cancelled by patient/staff |
| ANY → RESCHEDULED | Rebooked to new slot |

---

## 💡 **4/12 – Prompt 1: Analyze Feature with AI**

**Prompt Used:**
> “Analyze `AppointmentStatusService` and identify all methods that should be tested.  
List dependencies, possible transitions, and edge cases for `changeStatus()`.”

**AI Output Summary:**
- Core method: `changeStatus()`
- 5 transition handlers: confirm, check-in, in-progress, complete, cancel
- Edge cases:
    - Invalid status (null)
    - Missing actor user
    - Missing prescription before completion
    - Cancelling completed appointment

---

## 🧩 **5/12 – Phase 2: Test Case Design (20’)**

**Prompt Used:**
> “Generate 15 test cases for AppointmentStatusService.changeStatus()  
including valid transitions and exception scenarios.”

### ✅ AI-Designed Test Categories

| Category | Test Case | Expected Result |
|-----------|------------|----------------|
| Happy Path | Confirm pending | Status → CONFIRMED |
| Happy Path | Check-in confirmed | Status → CHECKED_IN |
| Happy Path | Start consultation | Status → IN_PROGRESS |
| Happy Path | Complete with prescription | Status → COMPLETED |
| Happy Path | Cancel appointment | Slot released |
| Edge | Complete w/o prescription | Throws IllegalStateException |
| Edge | Cancel completed | Throws IllegalStateException |
| Edge | Invalid newStatus=null | Throws IllegalStateException |
| Error | Actor not found | Throws ResourceNotFoundException |
| Error | Appointment not found | Throws ResourceNotFoundException |
| Validation | Confirm non-pending | Throws IllegalStateException |
| Validation | Check-in wrong state | Throws IllegalStateException |
| Validation | Start before check-in | Throws IllegalStateException |
| Other | Reschedule appointment | Status → RESCHEDULED |
| Other | Cancel without slot | No slotRepo.save() |

🎯 **Total:** 15 test cases (TC01 – TC15)

---

## 💻 **6/12 – Phase 3: Test Coding (75’)**

**Prompt Used:**
> “Generate full JUnit 5 + Mockito test class for AppointmentStatusService with 15 test cases.  
Integrate custom mock packages for Slot, User, and Prescription.”

**Key Techniques Used:**
- `@ExtendWith(MockitoExtension.class)`
- `@MockitoSettings(strictness = LENIENT)`
- AssertJ fluent assertions
- External mock packages for isolation

### 📦 Mock Packages
| Mock | Purpose |
|------|----------|
| `UserRepositoryMock` | Simulates receptionist/doctor retrieval |
| `SlotRepositoryMock` | Provides sample `ShiftSlot` data |
| `PrescriptionRepositoryMock` | Toggles presence of prescription |

---

## 🧪 **7/12 – Example Test Snippets**

```java
@Test
void shouldConfirmPendingAppointment() {
    when(appointmentRepo.findById(1L)).thenReturn(Optional.of(appointment));
    when(userRepo.findById(2L)).thenReturn(UserRepositoryMock.mockDoctor(2L));
    when(appointmentRepo.save(any())).thenReturn(appointment);

    AppointmentDto result = service.changeStatus(1L, AppointmentStatus.CONFIRMED, 2L);

    assertThat(result.getStatus()).isEqualTo(AppointmentStatus.CONFIRMED);
    verify(appointmentRepo).save(any());
}

@Test
void shouldThrowWhenCompleteWithoutPrescription() {
    appointment.setStatus(AppointmentStatus.IN_PROGRESS);
    when(appointmentRepo.findById(1L)).thenReturn(Optional.of(appointment));
    when(prescriptionRepo.existsByAppointmentId(1L))
        .thenReturn(PrescriptionRepositoryMock.noPrescription());

    assertThatThrownBy(() ->
        service.changeStatus(1L, AppointmentStatus.COMPLETED, null)
    ).isInstanceOf(IllegalStateException.class);
}
🧰 8/12 – Phase 4: Debugging (40’)
Common issues fixed:

Issue	Resolution
NullPointerException from slot	Added SlotRepositoryMock
UnnecessaryStubbingException	Set Strictness.LENIENT
Invalid User Mock	Fixed using UserRepositoryMock
Coverage < 80%	Added tests for exception flows

✅ All 15 tests pass successfully.

⚡ 9/12 – Phase 5: Optimization & Mocking (15’)
1️⃣ Coverage Optimization
Added missing paths: reschedule, cancel-without-slot

Verified repository save() calls via verify()

2️⃣ Isolated Mocking
Mocks simulate repository behavior without any database dependency.

java
Copy code
when(prescriptionRepo.existsByAppointmentId(1L))
    .thenReturn(PrescriptionRepositoryMock.hasPrescription());
✅ Final Coverage:
Metric	Result
Line Coverage	95%
Branch Coverage	86%

📚 10/12 – Phase 6: Documentation & Demo (15’)
Folder Structure
swift
Copy code
src/test/java/com/nano/clinicbooking/
 ├── mocks/
 │   ├── UserRepositoryMock.java
 │   ├── SlotRepositoryMock.java
 │   └── PrescriptionRepositoryMock.java
 └── service/Appointment/
     └── AppointmentStatusServiceTest.java
Run Commands
bash
Copy code
.\mvnw.cmd clean test
.\mvnw.cmd clean test jacoco:report
Result:
✅ 15/15 Tests Passed
✅ Jacoco Report: 95% Coverage

🏁 11/12 – Final Results
Metric	Result
Feature Tested	AppointmentStatusService.changeStatus()
Framework	JUnit 5 + Mockito + AssertJ
Test Cases	15
Coverage (Lines)	95%
Coverage (Branches)	86%
Errors	0
AI Role	Analysis → Design → Code → Debug → Optimize → Document

🧾 12/12 – Conclusion
The AI-assisted unit testing process successfully produced a
robust and isolated test suite for AppointmentStatusService.changeStatus().

All 15 cases executed successfully with ≥95% coverage using fully mocked repositories.

This demonstrates effective human–AI collaboration in software testing and documentation,
ensuring both quality and reproducibility across the project.

bash
Copy code
📦 Deliverables
/reports/
 ├── README_UnitTest.md
 ├── AI_Prompt_Log.md
 ├── testcase_matrix.xlsx
 ├── test_log.md
 └── screenshots/jacoco_report.png