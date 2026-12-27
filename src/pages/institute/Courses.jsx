import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import {
    ArrowUpRight,
    BookOpen,
    Layers,
    Plus,
} from "lucide-react";
import DataTable from "../../components/DataTable";
import {
    getCourses,
    updateCourse,
    deleteCourse,
} from "../../api/institute.api";

export default function Courses() {
    const [courses, setCourses] = useState([]);

    const loadCourses = async () => {
        try {
            const response = await getCourses();

            if (response.success) {
                setCourses(response.data);
            }
        } catch (error) {
            console.error(error);
        }
    };

    useEffect(() => {
        let active = true;
        getCourses()
            .then((response) => {
                if (active && response.success) {
                    setCourses(response.data);
                }
            })
            .catch((error) => {
                if (active) console.error(error);
            });

        return () => {
            active = false;
        };
    }, []);

    const batchCount = courses.reduce(
        (total, course) => total + Number(course.batch_count || 0),
        0,
    );
    const describedCourseCount = courses.filter(
        (course) => course.description?.trim(),
    ).length;

    const columns = [
        {
            key: "name",
            header: "Course",
            value: (course) => course.name,
            render: (course) => (
                <span className="course-directory-name">
                    <span className="course-directory-icon"><BookOpen size={17} /></span>
                    <strong>{course.name}</strong>
                </span>
            ),
        },
        {
            key: "description",
            header: "Description",
            value: (course) => course.description || "-",
        },
        {
            key: "batches",
            header: "Batches",
            value: (course) => course.batch_count,
            render: (course) => (
                <span className="course-batch-pill">
                    <Layers size={13} />
                    {Number(course.batch_count || 0).toLocaleString("en-IN")}
                </span>
            ),
        },
        {
            key: "actions",
            header: "Actions",
            sortable: false,
            searchable: false,
            render: (course) => (
                <div className="course-directory-actions">
                    <button type="button" className="course-directory-action edit" onClick={async () => {
                        const updatedName = window.prompt("Course name", course.name);
                        if (updatedName === null) return;
                        const updatedDescription = window.prompt("Description", course.description || "");
                        if (updatedDescription === null) return;
                        try {
                            await updateCourse(course.id, { name: updatedName, description: updatedDescription });
                            await loadCourses();
                        } catch (error) {
                            alert(error.response?.data?.message || "Could not update course");
                        }
                    }}>Edit</button>
                    <button type="button" className="course-directory-action delete" onClick={async () => {
                        if (!window.confirm(`Delete ${course.name}?`)) return;
                        try {
                            await deleteCourse(course.id);
                            await loadCourses();
                        } catch (error) {
                            alert(error.response?.data?.message || "Could not delete course");
                        }
                    }} aria-label={`Delete ${course.name}`}>Delete</button>
                </div>
            ),
        },
    ];

    return (
        <div className="page institute-directory-page course-directory-page">
            <header className="directory-hero course-directory-hero">
                <div>
                    <span className="directory-eyebrow">ACADEMIC PROGRAMS</span>
                    <h1>Courses</h1>
                    <p>Organize your curriculum and keep every batch connected.</p>
                </div>
                <Link className="directory-primary-action" to="/institute/courses/create">
                    <Plus size={17} />
                    Add course
                </Link>
            </header>

            <section className="directory-stat-grid" aria-label="Course summary">
                <article className="directory-stat-card">
                    <span className="directory-stat-icon blue"><BookOpen size={19} /></span>
                    <span><small>Total courses</small><strong>{courses.length.toLocaleString("en-IN")}</strong></span>
                    <ArrowUpRight size={16} className="directory-stat-arrow" />
                </article>
                <article className="directory-stat-card">
                    <span className="directory-stat-icon violet"><Layers size={19} /></span>
                    <span><small>Course batches</small><strong>{batchCount.toLocaleString("en-IN")}</strong></span>
                    <ArrowUpRight size={16} className="directory-stat-arrow" />
                </article>
                <article className="directory-stat-card">
                    <span className="directory-stat-icon green"><BookOpen size={19} /></span>
                    <span><small>With descriptions</small><strong>{describedCourseCount.toLocaleString("en-IN")}</strong></span>
                    <ArrowUpRight size={16} className="directory-stat-arrow" />
                </article>
            </section>

            <section className="directory-table-panel">
                <div className="directory-table-heading">
                    <div>
                        <h2>Course catalog</h2>
                        <p>View and update the programs offered by your institute.</p>
                    </div>
                    <span className="directory-record-count">
                        {courses.length.toLocaleString("en-IN")} courses
                    </span>
                </div>
                <DataTable
                    columns={columns}
                    rows={courses}
                    rowKey={(course) => course.id}
                    emptyMessage="No courses found. Add your first course to get started."
                    searchPlaceholder="Search courses..."
                    className="directory-data-table"
                    cardClassName="directory-table-card"
                    tableClassName="course-directory-table"
                />
            </section>
        </div>
    );
}
