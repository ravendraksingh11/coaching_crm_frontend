import {
  BrowserRouter,
  Routes,
  Route,
  Navigate,
} from "react-router-dom";

import Login from "./pages/auth/Login";

import SuperAdminLayout
  from "./layouts/SuperAdminLayout";

import InstituteLayout
  from "./layouts/InstituteLayout";

import SuperAdminDashboard
  from "./pages/super-admin/Dashboard";

import Institutes
  from "./pages/super-admin/Institutes";

import Plans
  from "./pages/super-admin/Plans";

import InstituteDashboard
  from "./pages/institute/Dashboard";

import Students from "./pages/institute/Students";
import StudentRecord from "./pages/institute/StudentRecord";
import CreateStudent from "./pages/institute/CreateStudent";
import Courses from "./pages/institute/Courses";
import CreateCourse from "./pages/institute/CreateCourse";
import Batches from "./pages/institute/Batches";
import CreateBatch from "./pages/institute/CreateBatch";
import Subscription from "./pages/institute/Subscription";
import Settings from "./pages/institute/Settings";
import Subscriptions from "./pages/super-admin/Subscriptions";
import StudentLayout from "./layouts/StudentLayout";
import ParentLayout from "./layouts/ParentLayout";
import TeacherLayout from "./layouts/TeacherLayout";
import StudentTests from "./pages/student/Tests";
import StudentTest from "./pages/student/Test";
import StudentAttendance from "./pages/student/Attendance";
import StudentTestResult from "./pages/student/TestResult";
import StudentFees from "./pages/student/Fees";
import ParentAttendance from "./pages/parent/Attendance";
import ParentPerformance from "./pages/parent/Performance";
import InstituteTests from "./pages/institute/Tests";
import TestCreateOne from "./pages/institute/test_1";
import ScanResults from "./pages/institute/ScanResults";
import ViewTest from "./pages/institute/ViewTest";
import AssignedTestStudents from "./pages/institute/AssignedTestStudents";
import InstituteAttendance from "./pages/institute/Attendance";
import BatchAttendanceReport from "./pages/institute/BatchAttendanceReport";
import InstituteFees from "./pages/institute/Fees";
import CreateAttendanceSession from "./pages/institute/CreateAttendanceSession";
import TakeAttendance from "./pages/institute/TakeAttendance";
import PublicLayout from "./pages/public/PublicLayout";
import Product from "./pages/public/Product";
import About from "./pages/public/About";
import Contact from "./pages/public/Contact";
import { PrivacyPolicy, TermsAndConditions } from "./pages/public/LegalPages";
import Enquiries from "./pages/super-admin/Enquiries";

function ProtectedRole({
  role,
  children,
}) {
  const token =
    localStorage.getItem("token");

  const user =
    JSON.parse(
      localStorage.getItem("user") ||
      "null"
    );

  if (!token || !user) {
    return (
      <Navigate
        to="/login"
        replace
      />
    );
  }

  if (user?.role !== role) {
    return (
      <Navigate
        to="/login"
        replace
      />
    );
  }

  return children;
}


export default function App() {

  return (
    <BrowserRouter>

      <Routes>

        <Route element={<PublicLayout />}>
          <Route path="/institexa" element={<Product />} />
          <Route path="/product" element={<Product />} />
          <Route path="/about" element={<About />} />
          <Route path="/contact" element={<Contact />} />
          <Route path="/privacy-policy" element={<PrivacyPolicy />} />
          <Route path="/terms-and-conditions" element={<TermsAndConditions />} />
        </Route>

        <Route
          path="/"
          element={<Login />}
        />

        <Route
          path="/login"
          element={<Login />}
        />


        {/* ============================
            SUPER ADMIN
        ============================ */}

        <Route
          path="/super-admin"
          element={
            <ProtectedRole
              role="SUPER_ADMIN"
            >
              <SuperAdminLayout />
            </ProtectedRole>
          }
        >

          <Route
            index
            element={
              <Navigate
                to="dashboard"
              />
            }
          />

          <Route
            path="dashboard"
            element={
              <SuperAdminDashboard />
            }
          />

          <Route
            path="institutes"
            element={
              <Institutes />
            }
          />

          <Route
            path="plans"
            element={
              <Plans />
            }
          />

          <Route
            path="enquiries"
            element={<Enquiries />}
          />

          {/* <Route
            path="subscription"
            element={
              <Subscription />
            }
          /> */}

          <Route path="subscriptions" element={<Subscriptions />} />

        </Route>

        <Route path="/teacher" element={<ProtectedRole role="TEACHER"><TeacherLayout /></ProtectedRole>}>
          <Route index element={<Navigate to="attendance" replace />} />
          <Route path="attendance" element={<InstituteAttendance />} />
          <Route path="attendance/report" element={<BatchAttendanceReport />} />
          <Route path="fees" element={<InstituteFees />} />
          <Route path="attendance/create" element={<CreateAttendanceSession />} />
          <Route path="attendance/session/:id" element={<TakeAttendance />} />
        </Route>

        <Route path="/parent" element={<ProtectedRole role="PARENT"><ParentLayout /></ProtectedRole>}>
          <Route index element={<Navigate to="attendance" replace />} />
          <Route path="attendance" element={<ParentAttendance />} />
          <Route path="performance" element={<ParentPerformance />} />
        </Route>

        <Route path="/student" element={<ProtectedRole role="STUDENT"><StudentLayout /></ProtectedRole>}>
          <Route index element={<Navigate to="tests" replace />} />
          <Route path="tests" element={<StudentTests />} />
          <Route path="tests/:id/result" element={<StudentTestResult />} />
          <Route path="tests/:id" element={<StudentTest />} />
          <Route path="attendance" element={<StudentAttendance />} />
          <Route path="fees" element={<StudentFees />} />
        </Route>


        {/* ============================
            INSTITUTE ADMIN
        ============================ */}

        <Route
          path="/institute"
          element={
            <ProtectedRole
              role="INSTITUTE_ADMIN"
            >
              <InstituteLayout />
            </ProtectedRole>
          }
        >

          <Route
            index
            element={
              <Navigate
                to="dashboard"
              />
            }
          />

          <Route
            path="dashboard"
            element={
              <InstituteDashboard />
            }
          />

          <Route
            path="students"
            element={<Students />}
          />
          <Route path="students/create" element={<CreateStudent />} />
          <Route path="students/:studentId/record" element={<StudentRecord />} />
          <Route path="students/:studentId/edit" element={<CreateStudent />} />

          <Route
            path="courses"
            element={<Courses />}
          />
          <Route path="courses/create" element={<CreateCourse />} />

          <Route
            path="batches"
            element={<Batches />}
          />
          <Route path="batches/create" element={<CreateBatch />} />

          <Route path="tests" element={<InstituteTests />} />
          <Route path="tests/create" element={<TestCreateOne />} />
          <Route path="tests/scan-results" element={<ScanResults />} />
          <Route path="tests/:testId/view" element={<ViewTest />} />
          <Route path="tests/:testId/students" element={<AssignedTestStudents />} />
          <Route path="attendance" element={<InstituteAttendance />} />
          <Route path="attendance/report" element={<BatchAttendanceReport />} />
          <Route path="fees" element={<InstituteFees />} />
          <Route path="attendance/create" element={<CreateAttendanceSession />} />
          <Route path="attendance/session/:id" element={<TakeAttendance />} />
          <Route path="settings" element={<Settings />} />

          <Route
            path="subscription"
            element={
              // <ProtectedRole allowedRoles={["INSTITUTE_ADMIN"]}>
              <Subscription />
              // </ProtectedRole>
            }
          />

        </Route>


        <Route
          path="*"
          element={
            <Navigate
              to="/"
              replace
            />
          }
        />

      </Routes>

    </BrowserRouter>
  );
}
