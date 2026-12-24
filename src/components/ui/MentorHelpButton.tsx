import React from 'react';
import { useNavigate } from 'react-router-dom';
import { UsersIcon } from 'lucide-react';
import { Button } from './Button';
import type { ButtonSize } from '../../utils/buttonClasses';

export interface MentorHelpContext {
  courseId?: string;
  courseTitle?: string;
  lessonId?: number;
  lessonTitle?: string;
  missedTopics?: string[];
}

interface MentorHelpButtonProps {
  size?: ButtonSize;
  className?: string;
  context?: MentorHelpContext;
}

export function MentorHelpButton({ size = 'md', className, context }: MentorHelpButtonProps) {
  const navigate = useNavigate();

  const handleClick = () => {
    const search = new URLSearchParams({ source: 'theory-dojo' });
    if (context?.courseId) search.set('course', context.courseId);
    if (context?.courseTitle) search.set('courseTitle', context.courseTitle);
    if (context?.lessonId) search.set('lesson', String(context.lessonId));
    if (context?.lessonTitle) search.set('lessonTitle', context.lessonTitle);
    if (context?.missedTopics?.length) {
      search.set('topics', context.missedTopics.join(','));
    }
    navigate(`/mentorship/mentors?${search.toString()}`);
  };

  return (
    <Button
      variant="secondary"
      size={size}
      className={className}
      onClick={handleClick}
    >
      <UsersIcon className="h-4 w-4" />
      Get mentor help
    </Button>
  );
}