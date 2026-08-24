// Static course content for 6.0001 / 6.100L — Introduction to CS and
// Programming Using Python. This mirrors the structure of the real course
// dashboard (lectures, readings, materials, psets, quizzes, finger exercises).
// It lives on the server so gated fields (e.g. slides) are only sent to
// authenticated students.

export type Lecture = {
  num: number;
  date: string; // ISO date
  title: string;
  topics: string[];
  reading: string;
  slides: string; // gated URL — real MIT OpenCourseWare slide deck
  recording: string; // gated URL — real MIT OpenCourseWare lecture video (may be empty)
};

export type Pset = {
  id: string;
  title: string;
  out: string;
  halfway: string;
  due: string;
  points: number;
  summary: string;
};

export type Quiz = {
  id: string;
  title: string;
  date: string;
  minutes: number;
  covers: string;
};

export type FingerExercise = {
  id: string;
  lecture: number;
  released: string;
  due: string;
  title: string;
};

export type Announcement = {
  id: number;
  date: string;
  title: string;
  body: string;
};

export const COURSE = {
  code: "6.0001 / 6.100L",
  name: "Introduction to CS and Programming Using Python",
  term: "Fall 2026",
  meeting: "Mon & Wed, 3:00–4:30 PM · Room 34-101",
  officeHours: "Tue/Thu 1–3 PM & Fri 10 AM–12 PM · Room 38-370 (via Help Queue)",
  instructors: ["Prof. Ana Bell", "Prof. Eric Grimson", "Prof. John Guttag"],
  units: "6-0-6 (12 units)",
  tagline:
    "A rigorous, hands-on introduction to computer science and Python 3 — for students with little or no programming experience.",
  description:
    "A rigorous introduction to computer science and programming for students with little or no prior experience. You'll learn computational thinking, the Python 3 language, algorithmic problem solving, testing and debugging, algorithmic complexity, and simple data structures — the foundations for using computation to model and solve real problems.",
};

export const ANNOUNCEMENTS: Announcement[] = [
  {
    id: 5,
    date: "2026-08-18",
    title: "Welcome to 6.100L, Fall 2026!",
    body: "Welcome! Please read the Course Info page, install Python 3.12 + VS Code before Lecture 1, and complete the Finger Exercise for Lecture 1 to warm up. Problem Set 0 goes out Wednesday.",
  },
  {
    id: 4,
    date: "2026-08-19",
    title: "Sign up for the Help Queue",
    body: "Office hours run through our online Help Queue. Log in, join the queue when you arrive at 38-370, and a TA will grab you in order. Remote OH slots are also available Friday mornings.",
  },
  {
    id: 3,
    date: "2026-08-20",
    title: "Micro Quiz 0 is diagnostic only",
    body: "MQ0 (first week of class) checks that your environment works and that you can submit — it does not count toward your grade. Treat it as a dry run for the real microquizzes.",
  },
];

// Real course materials, sourced from MIT OpenCourseWare (Creative Commons
// BY-NC-SA). 6.0001 covers Python fundamentals → OOP → complexity →
// search/sort; the later data-science lectures (plotting, dynamic programming,
// optimization, stochastic thinking) come from 6.0002. Each lecture links to
// the real OCW slide deck and lecture video.
const OCW1 =
  "https://ocw.mit.edu/courses/6-0001-introduction-to-computer-science-and-programming-in-python-fall-2016";
const OCW2 =
  "https://ocw.mit.edu/courses/6-0002-introduction-to-computational-thinking-and-data-science-fall-2016";

// 6.0001 slide decks are the real MIT OCW PDFs, hosted locally under
// /materials. 6.0002 decks (data-science lectures) link to OCW's slide pages.
// Recordings link to the OCW lecture-video pages.
const s1 = (deck: number) => `/materials/lec${deck}.pdf`;
const s2 = (deck: number) => `${OCW2}/resources/mit6_0002f16_lec${deck}/`;
const v = (base: string, slug: string) => `${base}/resources/${slug}/`;

const OCW_MATERIALS: Record<number, { slides: string; recording: string }> = {
  1: { slides: s1(1), recording: v(OCW1, "lecture-1-what-is-computation") },
  2: { slides: s1(2), recording: v(OCW1, "lecture-2-branching-and-iteration") },
  3: { slides: s1(3), recording: v(OCW1, "lecture-3-string-manipulation-guess-and-check-approximations-bisection") },
  4: { slides: s1(3), recording: v(OCW1, "lecture-3-string-manipulation-guess-and-check-approximations-bisection") },
  5: { slides: s1(4), recording: v(OCW1, "lecture-4-decomposition-abstraction-and-functions") },
  6: { slides: s1(4), recording: v(OCW1, "lecture-4-decomposition-abstraction-and-functions") },
  7: { slides: s1(5), recording: v(OCW1, "lecture-5-tuples-lists-aliasing-mutability-and-cloning") },
  8: { slides: s1(6), recording: v(OCW1, "lecture-6-recursion-and-dictionaries") },
  9: { slides: s1(6), recording: v(OCW1, "lecture-6-recursion-and-dictionaries") },
  10: { slides: s1(7), recording: v(OCW1, "lecture-7-testing-debugging-exceptions-and-assertions") },
  11: { slides: s1(7), recording: v(OCW1, "lecture-7-testing-debugging-exceptions-and-assertions") },
  12: { slides: s1(8), recording: v(OCW1, "lecture-8-object-oriented-programming") },
  13: { slides: s1(8), recording: v(OCW1, "lecture-8-object-oriented-programming") },
  14: { slides: s1(9), recording: v(OCW1, "lecture-9-python-classes-and-inheritance") },
  15: { slides: s1(10), recording: v(OCW1, "lecture-10-understanding-program-efficiency-part-1") },
  16: { slides: s1(11), recording: v(OCW1, "lecture-11-understanding-program-efficiency-part-2") },
  17: { slides: s1(12), recording: v(OCW1, "lecture-12-searching-and-sorting") },
  18: { slides: s1(12), recording: v(OCW1, "lecture-12-searching-and-sorting") },
  // Data-science topics — 6.0002 decks.
  19: { slides: s2(5), recording: v(OCW2, "lecture-5-random-walks") },
  20: { slides: s2(2), recording: v(OCW2, "lecture-2-optimization-problems") },
  21: { slides: s2(1), recording: v(OCW2, "lecture-1-introduction-and-optimization-problems") },
  22: { slides: s2(4), recording: v(OCW2, "lecture-4-stochastic-thinking") },
  // Review / wrap-up — point to the full OCW course archive; no new video.
  23: { slides: `${OCW1}/`, recording: "" },
  24: { slides: `${OCW1}/`, recording: "" },
};

// 24-lecture calendar spanning the term. Dates are Mondays/Wednesdays.
export const LECTURES: Lecture[] = [
  { num: 1, date: "2026-09-08", title: "Introduction & Python Basics", topics: ["What is computation", "Objects & types", "Variables", "Expressions"], reading: "Ch. 1–2" },
  { num: 2, date: "2026-09-10", title: "Core Elements of Programs", topics: ["Strings", "Input/output", "Branching", "Conditionals"], reading: "Ch. 2–3" },
  { num: 3, date: "2026-09-15", title: "Simple Algorithms", topics: ["While & for loops", "Iteration", "Guess-and-check", "Approximation"], reading: "Ch. 3" },
  { num: 4, date: "2026-09-17", title: "Bisection & Floats", topics: ["Bisection search", "Floating-point", "Newton-Raphson"], reading: "Ch. 3–4" },
  { num: 5, date: "2026-09-22", title: "Decomposition & Abstraction", topics: ["Functions", "Scope", "Specifications", "Keyword args"], reading: "Ch. 4" },
  { num: 6, date: "2026-09-24", title: "Functions as Objects", topics: ["Higher-order functions", "Lambda", "Function scope"], reading: "Ch. 4–5" },
  { num: 7, date: "2026-09-29", title: "Tuples & Lists", topics: ["Tuples", "Lists", "Mutability", "Aliasing", "Cloning"], reading: "Ch. 5" },
  { num: 8, date: "2026-10-01", title: "Recursion", topics: ["Recursive thinking", "Base cases", "Fibonacci", "Towers of Hanoi"], reading: "Ch. 6" },
  { num: 9, date: "2026-10-06", title: "Dictionaries", topics: ["Dictionaries", "Keys & values", "Memoization"], reading: "Ch. 5–6" },
  { num: 10, date: "2026-10-08", title: "Testing & Debugging", topics: ["Black-box testing", "Glass-box testing", "Debugging strategy"], reading: "Ch. 7" },
  { num: 11, date: "2026-10-15", title: "Exceptions & Assertions", topics: ["try/except", "Raising exceptions", "Assertions"], reading: "Ch. 7" },
  { num: 12, date: "2026-10-20", title: "Object Oriented Programming", topics: ["Classes", "Instances", "Attributes", "Methods"], reading: "Ch. 8" },
  { num: 13, date: "2026-10-22", title: "OOP Deep Dive", topics: ["Getters/setters", "__str__", "Information hiding"], reading: "Ch. 8" },
  { num: 14, date: "2026-10-27", title: "Inheritance", topics: ["Subclasses", "Overriding", "isinstance", "Class variables"], reading: "Ch. 9" },
  { num: 15, date: "2026-10-29", title: "Program Efficiency I", topics: ["Timing vs counting", "Big-O notation", "Orders of growth"], reading: "Ch. 10" },
  { num: 16, date: "2026-11-03", title: "Program Efficiency II", topics: ["Complexity classes", "Constant/linear/quadratic", "Log & exponential"], reading: "Ch. 10" },
  { num: 17, date: "2026-11-05", title: "Searching", topics: ["Linear search", "Binary search", "Search on sorted lists"], reading: "Ch. 11" },
  { num: 18, date: "2026-11-10", title: "Sorting", topics: ["Bubble sort", "Selection sort", "Merge sort"], reading: "Ch. 11" },
  { num: 19, date: "2026-11-12", title: "Plotting & Data", topics: ["Matplotlib", "Visualizing data", "Reading files"], reading: "Ch. 12" },
  { num: 20, date: "2026-11-17", title: "Dynamic Programming", topics: ["Overlapping subproblems", "Optimal substructure", "Knapsack"], reading: "Ch. 12" },
  { num: 21, date: "2026-11-19", title: "Computational Models", topics: ["Optimization", "Greedy algorithms", "Trade-offs"], reading: "Ch. 13" },
  { num: 22, date: "2026-11-24", title: "Stochastic Thinking", topics: ["Randomness", "Probability", "Simulations"], reading: "Ch. 14" },
  { num: 23, date: "2026-12-01", title: "Putting It Together", topics: ["Design patterns review", "Program design", "Practice problems"], reading: "Review" },
  { num: 24, date: "2026-12-03", title: "Course Wrap-Up", topics: ["Where to go next", "6.101 preview", "Final review"], reading: "Review" },
].map((l) => ({ ...l, ...OCW_MATERIALS[l.num] }));

export const PSETS: Pset[] = [
  { id: "ps0", title: "Problem Set 0 — Getting Started", out: "2026-09-10", halfway: "2026-09-15", due: "2026-09-17", points: 10, summary: "Install Python & VS Code, write your first program that computes and prints a value. Verifies your toolchain works end-to-end." },
  { id: "ps1", title: "Problem Set 1 — Paying Off Debt", out: "2026-09-17", halfway: "2026-09-22", due: "2026-09-24", points: 20, summary: "Use loops and bisection search to compute credit-card payoff and the lowest fixed monthly payment that clears a balance in a year." },
  { id: "ps2", title: "Problem Set 2 — Hangman", out: "2026-09-29", halfway: "2026-10-06", due: "2026-10-08", points: 25, summary: "Build the classic Hangman game using strings, loops, and functions with clean decomposition and specifications." },
  { id: "ps3", title: "Problem Set 3 — Word Games", out: "2026-10-08", halfway: "2026-10-15", due: "2026-10-20", points: 25, summary: "Implement a Scrabble-style word game with dictionaries and scoring; practice with data structures and testing." },
  { id: "ps4", title: "Problem Set 4 — Simulating Robots", out: "2026-10-27", halfway: "2026-11-03", due: "2026-11-05", points: 30, summary: "Model a room-cleaning robot simulation with classes and inheritance; run stochastic trials to estimate performance." },
  { id: "ps5", title: "Problem Set 5 — Web Crawler & RSS", out: "2026-11-12", halfway: "2026-11-17", due: "2026-11-19", points: 30, summary: "Parse RSS feeds, filter news stories with triggers, and tie together OOP, inheritance, and efficiency ideas." },
];

export const QUIZZES: Quiz[] = [
  { id: "mq0", title: "Micro Quiz 0 (diagnostic)", date: "2026-09-15", minutes: 15, covers: "Mechanics only — not graded" },
  { id: "mq1", title: "Micro Quiz 1", date: "2026-09-22", minutes: 30, covers: "Lectures 1–4" },
  { id: "mq2", title: "Micro Quiz 2", date: "2026-09-29", minutes: 30, covers: "Lectures 5–6" },
  { id: "mq3", title: "Micro Quiz 3", date: "2026-10-06", minutes: 30, covers: "Lectures 7–8" },
  { id: "mq4", title: "Micro Quiz 4", date: "2026-10-15", minutes: 30, covers: "Lectures 9–11" },
  { id: "mq5", title: "Micro Quiz 5", date: "2026-10-22", minutes: 30, covers: "Lectures 12–13" },
  { id: "mq6", title: "Micro Quiz 6", date: "2026-10-29", minutes: 30, covers: "Lecture 14" },
  { id: "mq7", title: "Micro Quiz 7", date: "2026-11-05", minutes: 30, covers: "Lectures 15–16" },
  { id: "mq8", title: "Micro Quiz 8", date: "2026-11-12", minutes: 30, covers: "Lectures 17–18" },
  { id: "mq9", title: "Micro Quiz 9", date: "2026-11-19", minutes: 30, covers: "Lectures 19–20" },
  { id: "mq10", title: "Micro Quiz 10", date: "2026-12-01", minutes: 30, covers: "Lectures 21–22" },
];

export const FINGER_EXERCISES: FingerExercise[] = LECTURES.map((l) => ({
  id: `fe${l.num}`,
  lecture: l.num,
  released: l.date,
  // due 2 days after release
  due: new Date(new Date(l.date).getTime() + 2 * 86400000)
    .toISOString()
    .slice(0, 10),
  title: `Finger Exercise ${l.num}: ${l.title}`,
}));

export const RESOURCES = [
  { group: "Getting Set Up", items: [
    { name: "Installing Python 3.12", desc: "Step-by-step setup for Windows, macOS, and Linux." },
    { name: "VS Code Setup Guide", desc: "Editor, extensions, and running your first file." },
    { name: "6.100L Style Guide", desc: "Naming, comments, docstrings, and specifications we expect." },
  ]},
  { group: "Getting Help", items: [
    { name: "Help Queue", desc: "Join the office-hours queue online and get seen in order." },
    { name: "Piazza", desc: "Ask and answer questions with staff and classmates." },
    { name: "AI Tutor", desc: "Practice concepts and debug with a Socratic AI tutor." },
  ]},
  { group: "Reference", items: [
    { name: "Python 3 Documentation", desc: "The official language and standard-library reference." },
    { name: "Course Textbook", desc: "Introduction to Computation and Programming Using Python (Guttag)." },
    { name: "MITx 6.00.1x", desc: "Optional supplementary finger exercises on edX." },
  ]},
];

// Everything the client is allowed to see when NOT logged in (slides/code/
// recordings stripped out for lectures).
export function publicCourse() {
  return {
    course: COURSE,
    announcements: ANNOUNCEMENTS,
    lectures: LECTURES.map(({ slides, recording, ...rest }) => ({
      ...rest,
      gated: true,
    })),
    psets: PSETS,
    quizzes: QUIZZES,
    fingerExercises: FINGER_EXERCISES,
    resources: RESOURCES,
  };
}

// Full course data for authenticated students (includes gated materials).
export function fullCourse() {
  return {
    course: COURSE,
    announcements: ANNOUNCEMENTS,
    lectures: LECTURES,
    psets: PSETS,
    quizzes: QUIZZES,
    fingerExercises: FINGER_EXERCISES,
    resources: RESOURCES,
  };
}

// A compact, plain-text snapshot of the syllabus for the course help bot.
// Kept factual and terse so the model answers from real course data rather
// than guessing. Does NOT include gated material URLs.
export function courseContext(): string {
  const lectures = LECTURES.map(
    (l) =>
      `  #${l.num} (${l.date}) ${l.title} — topics: ${l.topics.join(
        ", "
      )}; reading: ${l.reading}`
  ).join("\n");
  const psets = PSETS.map(
    (p) =>
      `  ${p.title} — out ${p.out}, due ${p.due} (${p.points} pts): ${p.summary}`
  ).join("\n");
  const quizzes = QUIZZES.map(
    (q) => `  ${q.title} — ${q.date}, ${q.minutes} min, covers ${q.covers}`
  ).join("\n");
  const announcements = ANNOUNCEMENTS.map(
    (a) => `  (${a.date}) ${a.title}: ${a.body}`
  ).join("\n");

  return `COURSE: ${COURSE.code} — ${COURSE.name} (${COURSE.term})
Units: ${COURSE.units}
Meetings: ${COURSE.meeting}
Office hours: ${COURSE.officeHours} (via the online Help Queue)
Instructors: ${COURSE.instructors.join(", ")}
Description: ${COURSE.description}

GRADING: Problem sets, in-class micro quizzes, and finger exercises. Micro Quiz 0 is diagnostic and does not count. The late policy and detailed rubric are on the Course Info page.

LECTURE SCHEDULE (24 lectures):
${lectures}

PROBLEM SETS:
${psets}

MICRO QUIZZES:
${quizzes}

FINGER EXERCISES: One per lecture, released on the lecture date and due 2 days later.

GETTING HELP: Online Help Queue (office hours), Piazza, and an AI Tutor for practice/debugging.

RECENT ANNOUNCEMENTS:
${announcements}

MATERIALS: Each lecture's slides and video come from MIT OpenCourseWare (6.0001 & 6.0002, Fall 2016, CC BY-NC-SA) and are available to logged-in students on the Schedule page.`;
}
