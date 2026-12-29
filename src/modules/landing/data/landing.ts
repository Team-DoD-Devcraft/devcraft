import {
  BookOpenIcon,
  Code2Icon,
  WrenchIcon,
  LayoutPanelLeftIcon,
  NotebookPenIcon,
  BugIcon,
  UsersIcon,
  GraduationCapIcon } from
"lucide-react";

export const navLinks = [
{ label: "How it works", href: "#how-it-works" },
{ label: "Learning spaces", href: "#learning-spaces" }];


export const steps = [
{
  icon: BookOpenIcon,
  title: "Learn",
  description: "Understand concepts through notes, videos and code puzzles."
},
{
  icon: Code2Icon,
  title: "Build",
  description: "Apply your knowledge in guided MERN projects."
},
{
  icon: WrenchIcon,
  title: "Improve",
  description: "Practise debugging and get help when you need it."
}];


export const spaces = [
{
  icon: LayoutPanelLeftIcon,
  title: "Guided Workspace",
  description: "Step-by-step projects with code validation.",
  to: "/guided"
},
{
  icon: NotebookPenIcon,
  title: "Theory Dojo",
  description: "Notes, videos and interactive code puzzles.",
  to: "/theory-dojo"
},
{
  icon: BugIcon,
  title: "Debug Arena",
  description: "Timed challenges to practise finding and fixing bugs.",
  to: "/debug-arena"
},
{
  icon: UsersIcon,
  title: "Community",
  description: "Technical articles and coding discussions.",
  to: "/community"
},
{
  icon: GraduationCapIcon,
  title: "Mentorship",
  description: "AI assistance and access to human mentors.",
  to: "/mentorship"
}];


export const footerLinks = [
{ label: "How it works", href: "#how-it-works" },
{ label: "Learning spaces", href: "#learning-spaces" },
{ label: "Blog", href: "#" },
{ label: "Support", href: "#" }];


export const sidebarItems = [
"Launchpad",
"Guided Workspace",
"Theory Dojo",
"Debug Arena",
"Community",
"Mentorship",
"Leaderboards"];


export const streakDays = [
{ day: "Mon", done: true },
{ day: "Tue", done: true },
{ day: "Wed", done: true },
{ day: "Thu", done: true },
{ day: "Fri", done: true },
{ day: "Sat", done: false },
{ day: "Sun", done: false }];