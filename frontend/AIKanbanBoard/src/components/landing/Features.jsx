import { motion } from "framer-motion";
import {
  Sparkles, Users, LayoutGrid, GitBranch, FileText, Command,
} from "lucide-react";
import SectionHeading from "./SectionHeading";
import DrawIcon from "./DrawIcon";

const EASE = [0.16, 1, 0.3, 1];

// the flagship capability — given the large gradient tile (the section's signature)
const flagship = {
  icon: Sparkles,
  title: "AI Task Generation",
  desc: "Describe a goal in one line and watch a prioritized, ready-to-refine backlog appear in seconds.",
};

// supporting capabilities — quiet, uniform cards
const features = [
  { icon: GitBranch, title: "AI Task Breakdown", desc: "Expand any complex task into clear, estimable subtasks with one click." },
  { icon: FileText, title: "AI Sprint Summaries", desc: "Concise progress reports highlighting what's done, pending and at risk." },
  { icon: Users, title: "Real-Time Collaboration", desc: "See teammates' moves instantly with live presence and an activity feed." },
  { icon: LayoutGrid, title: "Drag & Drop Boards", desc: "Smooth, fast kanban with Todo, In Progress, Review and Done." },
  { icon: Command, title: "Command Menu", desc: "Press ⌘K to jump anywhere, search tasks, or spin up a board." },
];

// mock tasks shown inside the flagship tile
const genTasks = [
  ["Set up referral rewards", "#0ea5e9"],
  ["Build the invite flow", "#2f8159"],
  ["Track conversions", "#d97706"],
];

const Features = () => (
  <></>
);

export default Features;
