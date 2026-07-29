import { Link } from "react-router-dom";
import { motion } from "framer-motion";
import { Sparkles, ArrowRight, Check, FileText } from "lucide-react";

const EASE = [0.16, 1, 0.3, 1];

const aiPoints = [
  "Generate a full backlog from a one-line goal",
  "Break any task into clear subtasks instantly",
  "Auto-summarize sprint progress, blockers and risks",
];

const mockTasks = [
  { title: "Design cart & checkout UI", tag: "High", color: "#ea580c" },
  { title: "Integrate Stripe payments", tag: "Urgent", color: "#e11d48" },
  { title: "Order confirmation emails", tag: "Medium", color: "#d97706" },
  { title: "Address validation", tag: "Low", color: "#0ea5e9" },
];

const AISpotlight = () => (
  <></>
);

export default AISpotlight;
