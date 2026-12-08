"""
AI-powered learning content services for Learning Studio.
This module integrates with Wagtail AI to provide programming education assistance.
"""

import logging
from typing import Any, Callable, TypeVar

from django.conf import settings

logger = logging.getLogger(__name__)

T = TypeVar("T")

# What every AI call returns when no backend is configured or the call fails.
AI_UNAVAILABLE = "The AI assistant is not available right now."

# Import Wagtail AI components
try:
    from wagtail_ai import ai

    WAGTAIL_AI_AVAILABLE = True
except ImportError:
    WAGTAIL_AI_AVAILABLE = False


class LearningContentAI:
    """
    Service class to use Wagtail AI in custom learning apps.
    Provides AI-powered content generation for programming education.
    """

    def __init__(self):
        self.ai_available = WAGTAIL_AI_AVAILABLE and hasattr(settings, "WAGTAIL_AI")
        if not self.ai_available:
            print("Warning: Wagtail AI is not properly configured. AI features will be disabled.")

    def _get_backend(self, feature=None):
        """Get the appropriate AI backend."""
        if not self.ai_available:
            return None

        try:
            if feature:
                return ai.get_backend(feature)
            return ai.get_backend()
        except Exception as e:
            print(f"Error getting AI backend: {e}")
            return None

    def _safe_ai_call(self, func: Callable[..., T], *args: Any, **kwargs: Any) -> T | str:
        """Safely call AI function with error handling."""
        if not self.ai_available:
            return AI_UNAVAILABLE

        try:
            return func(*args, **kwargs)
        except Exception as e:
            # The exception text names settings and keys; keep it in the log
            # and out of what the learner reads.
            logger.error(f"AI service error: {e}")
            return AI_UNAVAILABLE

    def generate_test_cases(self, function_code: str) -> str:
        """Generate test cases for coding exercises."""

        def _call():
            backend = self._get_backend()
            if not backend:
                return AI_UNAVAILABLE

            prompt = "Generate comprehensive test cases for this function. Include edge cases:"
            response = backend.prompt_with_context(pre_prompt=prompt, context=function_code)
            return response.text()

        return self._safe_ai_call(_call)

    def improve_lesson_content(self, lesson_text: str) -> str:
        """Use AI to improve lesson content."""

        def _call():
            backend = self._get_backend()
            if not backend:
                return lesson_text  # Return original if AI unavailable

            prompt = "Improve this programming lesson content for clarity and engagement:"
            response = backend.prompt_with_context(pre_prompt=prompt, context=lesson_text)
            return response.text()

        return self._safe_ai_call(_call)

    def generate_code_examples(self, concept: str) -> str:
        """Generate code examples for programming concepts."""

        def _call():
            backend = self._get_backend()
            if not backend:
                return AI_UNAVAILABLE

            prompt = f"Generate practical, well-commented code examples for this programming concept: {concept}. Include multiple examples with different difficulty levels."
            response = backend.prompt_with_context(pre_prompt=prompt, context=concept)
            return response.text()

        return self._safe_ai_call(_call)

    def generate_course_description(self, course_title: str, difficulty: str = "beginner") -> str:
        """Generate AI-enhanced course description."""

        def _call():
            backend = self._get_backend()
            if not backend:
                return f"A comprehensive {difficulty} level course on {course_title}"

            prompt = f"Create an engaging course description for a {difficulty} level programming course on {course_title}. Include what students will learn and why it's valuable."
            response = backend.prompt_with_context(
                pre_prompt=prompt, context=f"Course: {course_title}, Level: {difficulty}"
            )
            return response.text()

        return self._safe_ai_call(_call)

    def generate_learning_objectives(self, course_title: str, description: str) -> str:
        """Generate specific learning objectives for a course."""

        def _call():
            backend = self._get_backend()
            if not backend:
                return f"Learning objectives for {course_title}:\n1. Understand core concepts\n2. Apply knowledge practically\n3. Build real-world projects"

            prompt = "Generate specific, measurable learning objectives for this programming course. Format as a numbered list."
            context = f"Course: {course_title}\nDescription: {description}"
            response = backend.prompt_with_context(pre_prompt=prompt, context=context)
            return response.text()

        return self._safe_ai_call(_call)

    def generate_prerequisites(self, course_title: str, difficulty: str) -> str:
        """Generate course prerequisites."""

        def _call():
            backend = self._get_backend()
            if not backend:
                if difficulty == "beginner":
                    return "No prior programming experience required."
                return f"Basic programming knowledge recommended for this {difficulty} course."

            prompt = f"List the prerequisites for a {difficulty} level course on {course_title}. Be specific about required knowledge and skills."
            response = backend.prompt_with_context(
                pre_prompt=prompt, context=f"Course: {course_title}, Level: {difficulty}"
            )
            return response.text()

        return self._safe_ai_call(_call)

    def generate_hints_for_exercise(self, exercise_description: str, student_code: str = "") -> str:
        """Generate helpful hints for students struggling with an exercise."""

        def _call():
            backend = self._get_backend()
            if not backend:
                return "Hint: Break down the problem into smaller steps and tackle each one individually."

            context = f"Exercise: {exercise_description}"
            if student_code:
                context += f"\nStudent's current attempt: {student_code}"

            prompt = "Provide helpful hints for this programming exercise. Don't give away the solution, but guide the student toward the right approach."
            response = backend.prompt_with_context(pre_prompt=prompt, context=context)
            return response.text()

        return self._safe_ai_call(_call)

    def review_student_code(self, code: str, exercise_description: str) -> str:
        """Provide constructive code review feedback."""

        def _call():
            backend = self._get_backend()
            if not backend:
                return AI_UNAVAILABLE

            prompt = """Review this student's code and provide constructive feedback focusing on:
            1. Code quality and best practices
            2. Potential improvements
            3. Learning opportunities
            4. Positive aspects
            
            Be encouraging and educational."""

            context = f"Exercise: {exercise_description}\nStudent Code: {code}"
            response = backend.prompt_with_context(pre_prompt=prompt, context=context)
            return response.text()

        return self._safe_ai_call(_call)

    def generate_learning_path(self, topic: str, student_level: str = "beginner") -> str:
        """Generate a structured learning path for a programming topic."""

        def _call():
            backend = self._get_backend()
            if not backend:
                return f"Learning path for {topic}:\n1. Basic concepts\n2. Practical exercises\n3. Advanced topics\n4. Real-world projects"

            prompt = f"""Create a structured learning path for {topic} suitable for a {student_level} level student.
            
            Include:
            1. Prerequisites
            2. Learning objectives
            3. Lesson sequence (with topics)
            4. Practice exercises
            5. Projects to build
            6. Resources for further learning
            
            Format as a clear, actionable roadmap."""

            response = backend.prompt_with_context(
                pre_prompt=prompt, context=f"Topic: {topic}, Level: {student_level}"
            )
            return response.text()

        return self._safe_ai_call(_call)

    def suggest_next_learning_step(self, current_progress: dict, skill_assessment: dict) -> str:
        """Suggest personalized next learning steps based on student progress."""

        def _call():
            backend = self._get_backend()
            if not backend:
                return "Continue practicing the fundamentals and try building small projects to apply what you've learned."

            prompt = """Based on this student's progress and skill assessment, suggest the most appropriate next learning step.

Consider:
1. Their current skill strengths and weaknesses
2. What they've recently completed successfully
3. Areas where they're struggling
4. Appropriate difficulty progression
5. Variety in learning (concepts, practice, projects)

Provide specific, actionable recommendations with brief explanations of why each step will help them grow."""

            context = f"Current progress: {current_progress}\nSkill assessment: {skill_assessment}"

            response = backend.prompt_with_context(pre_prompt=prompt, context=context)
            return response.text()

        return self._safe_ai_call(_call)


# Global instance for easy import
learning_ai = LearningContentAI()
