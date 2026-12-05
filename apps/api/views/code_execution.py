"""
Code execution views for running and evaluating code submissions.
"""

import logging
from django.conf import settings
from django.db import IntegrityError, transaction
from django.shortcuts import get_object_or_404
from django.utils.decorators import method_decorator
from django_ratelimit.decorators import ratelimit
from rest_framework import status, permissions
from rest_framework.decorators import api_view, permission_classes
from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response
from rest_framework.views import APIView

from apps.learning.models import Exercise
from apps.learning.exercise_models import Submission
from apps.learning.code_execution import (
    MAX_TEST_CASES,
    ExecutionUnavailable,
    exercise_evaluator,
)
from apps.learning.services import AI_UNAVAILABLE, learning_ai
from ..serializers import (
    CodeExecutionRequestSerializer, CodeExecutionResponseSerializer,
    AIAssistanceRequestSerializer, AIAssistanceResponseSerializer
)
from ..services import CodeExecutionService
from ..services.code_execution_service import CodeExecutionUnavailable

# Longest program output and error text kept on a Submission row.
MAX_STORED_OUTPUT = 10000

logger = logging.getLogger(__name__)


def _storable(text: object, limit: int = MAX_STORED_OUTPUT) -> str:
    """Text that PostgreSQL will accept: no NUL characters, bounded length."""
    return str(text or '').replace('\x00', '')[:limit]


def _execution_unavailable() -> Response:
    return Response({
        'success': False,
        'error': 'Code execution service temporarily unavailable',
        'message': 'Our secure code execution environment is currently offline. Please try again in a few moments.',
        'details': 'Docker container service is required for secure code execution.'
    }, status=status.HTTP_503_SERVICE_UNAVAILABLE)


def _body_must_be_an_object() -> Response:
    """400 for a JSON body that is a list, a string or a number."""
    return Response({
        'success': False,
        'error': 'Request body must be a JSON object'
    }, status=status.HTTP_400_BAD_REQUEST)


@api_view(['POST'])
@permission_classes([IsAuthenticated])  # 🔒 SECURITY FIX: Require authentication
@ratelimit(key='user', rate='10/m', method='POST', block=True)  # 🔒 SECURITY: Rate limit per user
@ratelimit(key='ip', rate='30/m', method='POST', block=True)  # 🔒 SECURITY: Rate limit per IP
def execute_code(request):
    """
    Execute Python code in a secure Docker environment.

    SECURITY NOTE: This endpoint requires authentication and Docker.
    The dangerous exec() fallback has been removed (CVE-2024-EXEC-001).

    Docker is REQUIRED for secure code execution. If Docker is unavailable,
    the service will return 503 Service Unavailable.
    """
    # Outside the try block, so a body that is not valid JSON is a 400 and
    # not swallowed by the blanket handler below.
    data = request.data
    if not isinstance(data, dict):
        return _body_must_be_an_object()

    try:
        code = data.get('code', '')

        # Validate input
        if not code or not isinstance(code, str):
            return Response({
                'success': False,
                'error': 'Valid code string is required'
            }, status=status.HTTP_400_BAD_REQUEST)

        # Only Python can be run. Any other language used to be run as
        # Python, and the resulting errors read as the learner's mistake.
        language = data.get('language') or 'python'
        if not isinstance(language, str) or language.lower() not in ('python', 'python3', 'py'):
            return Response({
                'success': False,
                'error': 'Only Python code can be run.'
            }, status=status.HTTP_400_BAD_REQUEST)

        # Length limit for safety
        if len(code) > 10000:
            return Response({
                'success': False,
                'error': 'Code exceeds maximum length of 10,000 characters'
            }, status=status.HTTP_400_BAD_REQUEST)

        # 🔒 SECURITY AUDIT LOG: Track all code execution attempts
        client_ip = request.META.get('REMOTE_ADDR', 'unknown')
        user_agent = request.META.get('HTTP_USER_AGENT', 'unknown')
        code_length = len(code)

        logger.info(
            f"CODE_EXECUTION_AUDIT: "
            f"user_id={request.user.id} "
            f"username={request.user.username} "
            f"ip={client_ip} "
            f"code_length={code_length} "
            f"user_agent={user_agent[:100]}"
        )

        # 🔒 SECURITY: Docker is REQUIRED - no fallback to exec()
        # The exec() fallback was removed due to security vulnerability CVE-2024-EXEC-001
        import time as time_module
        start_time = time_module.time()

        try:
            result = CodeExecutionService.execute_code(
                code=code,
                test_cases=[],
                time_limit=5,
                use_cache=False
            )

            execution_success = result.get('success', False)
            execution_time = time_module.time() - start_time

            # 🔒 SECURITY AUDIT LOG: Log execution result
            logger.info(
                f"CODE_EXECUTION_RESULT: "
                f"user_id={request.user.id} "
                f"success={execution_success} "
                f"execution_time={execution_time:.3f}s "
                f"executor={'docker' if 'from_cache' not in result or not result.get('from_cache') else 'docker_cached'}"
            )

            return Response(result)

        except Exception as docker_error:
            # 🔒 SECURITY: Docker unavailable - return error instead of using exec()
            logger.error(
                f"CODE_EXECUTION_UNAVAILABLE: "
                f"user_id={request.user.id} "
                f"docker_error={str(docker_error)[:200]} "
                f"Service unavailable - exec() fallback has been removed for security"
            )

            return Response({
                'success': False,
                'error': 'Code execution service temporarily unavailable',
                'message': 'Our secure code execution environment is currently offline. Please try again in a few moments.',
                'details': 'Docker container service is required for secure code execution.'
            }, status=status.HTTP_503_SERVICE_UNAVAILABLE)

    except Exception as e:
        logger.error(f"Code execution error: {e}")
        return Response({
            'success': False,
            'error': 'Internal server error during code execution'
        }, status=status.HTTP_500_INTERNAL_SERVER_ERROR)


@api_view(['POST'])
@permission_classes([IsAuthenticated])
@ratelimit(key='user', rate='20/m', method='POST', block=True)  # 🔒 SECURITY: Higher limit for exercise submissions
def submit_exercise_code(request, exercise_id):
    """Submit code for an exercise using Docker executor."""
    # Outside the try block, so a missing or unpublished exercise is a 404,
    # and a body that is not valid JSON a 400, instead of being swallowed by
    # the blanket handler below.
    exercise = get_object_or_404(Exercise, id=exercise_id, is_published=True)
    data = request.data
    if not isinstance(data, dict):
        return _body_must_be_an_object()

    try:
        code = data.get('code', '')

        if not isinstance(code, str):
            return Response({
                'success': False,
                'error': 'Valid code string is required'
            }, status=status.HTTP_400_BAD_REQUEST)

        # 🔒 SECURITY AUDIT LOG: Track exercise submission attempts
        client_ip = request.META.get('REMOTE_ADDR', 'unknown')
        logger.info(
            f"EXERCISE_SUBMISSION_AUDIT: "
            f"user_id={request.user.id} "
            f"exercise_id={exercise_id} "
            f"exercise_title={exercise.title} "
            f"ip={client_ip} "
            f"code_length={len(code)}"
        )

        if not code.strip():
            return Response({
                'success': False,
                'error': 'No code provided'
            }, status=status.HTTP_400_BAD_REQUEST)

        # The same limit execute_code applies to v1/execute/.
        if len(code) > 10000:
            return Response({
                'success': False,
                'error': 'Code exceeds maximum length of 10,000 characters'
            }, status=status.HTTP_400_BAD_REQUEST)

        # Get test cases for the exercise
        exercise_test_cases = list(exercise.test_cases.all())
        test_cases = []
        for test_case in exercise_test_cases:
            test_cases.append({
                'name': test_case.name,
                'test_code': f'result = {test_case.input_data}; print(result)',
                'expected_output': test_case.expected_output,
                'input_data': test_case.input_data
            })

        # Execute code with test cases using the service. It raises when
        # Docker is unavailable; answer 503 as the execute endpoints do.
        try:
            result = CodeExecutionService.execute_with_test_cases(
                code=code,
                test_cases=test_cases,
                time_limit=30,
                memory_limit=256
            )
        except CodeExecutionUnavailable as docker_error:
            logger.error(
                f"CODE_EXECUTION_UNAVAILABLE: "
                f"user_id={request.user.id} "
                f"docker_error={str(docker_error)[:200]}"
            )
            return _execution_unavailable()

        # The executor reports its own failures (no image, no daemon,
        # unreadable container output) as a result, not an exception. That is
        # not the learner's attempt: save nothing and do not send back the
        # internal error text.
        if not result.get('success') and result.get('error_type') == 'system':
            logger.error(
                f"CODE_EXECUTION_SYSTEM_ERROR: "
                f"user_id={request.user.id} "
                f"error={str(result.get('error', ''))[:200]}"
            )
            return _execution_unavailable()

        # Internal detail that can carry the test cases' expected output.
        result.pop('raw_output', None)
        result.pop('traceback', None)

        # Determine submission status. is_correct is the service's verdict
        # (PASSING_SCORE); the executor's own error_type names a timeout.
        if result.get('success'):
            submission_status = 'passed' if result.get('is_correct') else 'failed'
        else:
            error_text = str(result.get('error', '')).lower()
            if (
                result.get('error_type') == 'timeout'
                or 'timeout' in error_text
                or 'timed out' in error_text
            ):
                submission_status = 'timeout'
            elif result.get('error_type') == 'memory' or 'memory' in error_text:
                submission_status = 'memory_exceeded'
            else:
                submission_status = 'error'

        # The executor reports peak memory in kilobytes; the model stores MB.
        memory_kb = result.get('memory_used')
        memory_mb = memory_kb / 1024 if isinstance(memory_kb, (int, float)) else None

        # Two requests sent close together read the same latest attempt and
        # the second insert breaks the unique (user, exercise, attempt_number)
        # rule. The code has already run by then, so take the next number
        # and try again instead of losing the submission.
        submission = None
        for _ in range(3):
            latest_submission = Submission.objects.filter(
                user=request.user,
                exercise=exercise
            ).order_by('-attempt_number').first()
            attempt_number = (latest_submission.attempt_number + 1) if latest_submission else 1
            try:
                with transaction.atomic():
                    submission = Submission.objects.create(
                        exercise=exercise,
                        user=request.user,
                        code=code.replace('\x00', ''),
                        status=submission_status,
                        score=result.get('score', 0),
                        passed_tests=result.get('passed_tests', 0),
                        total_tests=result.get('total_tests', 0),
                        execution_time=result.get('execution_time'),
                        memory_used=memory_mb,
                        output=_storable(result.get('stdout')),
                        error_message=_storable(result.get('error') or result.get('stderr')),
                        attempt_number=attempt_number
                    )
                break
            except IntegrityError:
                continue
        if submission is None:
            return Response({
                'success': False,
                'error': 'Another submission for this exercise is being saved. Please submit again.'
            }, status=status.HTTP_409_CONFLICT)

        # Learners must not read the answers to hidden test cases: for those,
        # send back only whether the case passed. The executor returns one
        # result per test case, in the order they were sent.
        test_results = result.get('test_results')
        if isinstance(test_results, list):
            result['test_results'] = [
                {
                    'test_number': index + 1,
                    'test_name': test_result.get('test_name', f'Test {index + 1}'),
                    'passed': bool(test_result.get('passed')),
                    'hidden': True,
                }
                if index < len(exercise_test_cases) and exercise_test_cases[index].is_hidden
                else test_result
                for index, test_result in enumerate(test_results)
            ]

        # Add submission ID to result
        result['submission_id'] = str(submission.submission_id)
        result['attempt_number'] = attempt_number

        return Response(result)

    except Exception as e:
        logger.error(f"Exercise submission error: {e}")
        return Response({
            'success': False,
            'error': 'Internal server error during submission evaluation'
        }, status=status.HTTP_500_INTERNAL_SERVER_ERROR)


@api_view(['GET'])
@permission_classes([IsAuthenticated])
def docker_status(request):
    """Get Docker system status and information."""
    try:
        status_info = CodeExecutionService.get_docker_status()
        return Response(status_info)
    except Exception as e:
        logger.error(f"Docker status error: {e}")
        return Response({
            'docker_available': False,
            'error': str(e)
        }, status=status.HTTP_500_INTERNAL_SERVER_ERROR)


@method_decorator(ratelimit(key='user', rate='10/m', method='POST', block=True), name='post')
@method_decorator(ratelimit(key='ip', rate='30/m', method='POST', block=True), name='post')
class CodeExecutionView(APIView):
    """API view for code execution - legacy endpoint for compatibility."""
    permission_classes = [permissions.IsAuthenticated]
    
    def post(self, request):
        serializer = CodeExecutionRequestSerializer(data=request.data)
        if serializer.is_valid():
            # Use the unified service. Docker is required: if it is unavailable
            # the service raises, and this endpoint answers 503 like execute_code.
            try:
                result = CodeExecutionService.execute_code(
                    code=serializer.validated_data['code'],
                    test_cases=serializer.validated_data.get('test_inputs', []),
                    time_limit=serializer.validated_data.get('timeout', 10),
                    use_cache=True
                )
            except Exception as docker_error:
                logger.error(
                    f"CODE_EXECUTION_UNAVAILABLE: "
                    f"user_id={request.user.id} "
                    f"docker_error={str(docker_error)[:200]}"
                )
                return Response({
                    'success': False,
                    'error': 'Code execution service temporarily unavailable',
                    'message': 'Our secure code execution environment is currently offline. Please try again in a few moments.',
                    'details': 'Docker container service is required for secure code execution.'
                }, status=status.HTTP_503_SERVICE_UNAVAILABLE)
            
            # Format response for legacy API
            response_serializer = CodeExecutionResponseSerializer({
                'success': result.get('success', False),
                'output': result.get('stdout', ''),
                'error': result.get('stderr', '') or result.get('error', ''),
                'execution_time': result.get('execution_time', 0),
                'memory_used': result.get('memory_used', 0)
            })
            
            return Response(response_serializer.data)
        return Response(serializer.errors, status=status.HTTP_400_BAD_REQUEST)


@method_decorator(
    ratelimit(
        key='user',
        rate=settings.RATE_LIMIT_SETTINGS['AI_REQUESTS'],
        method='POST',
        block=True
    ),
    name='post'
)
class AIAssistanceView(APIView):
    """API view for AI-powered assistance."""
    permission_classes = [permissions.IsAuthenticated]
    
    def post(self, request):
        serializer = AIAssistanceRequestSerializer(data=request.data)
        if serializer.is_valid():
            assistance_type = serializer.validated_data['assistance_type']
            content = serializer.validated_data['content']
            context = serializer.validated_data.get('context', '')
            difficulty = serializer.validated_data.get('difficulty_level', 'beginner')
            
            try:
                response = self._get_ai_response(
                    assistance_type, content, context, difficulty
                )
                
                # The service reports "no AI backend" as this text, not as
                # an exception. That is not an answer: say so honestly.
                if response == AI_UNAVAILABLE:
                    return Response(AIAssistanceResponseSerializer({
                        'assistance_type': assistance_type,
                        'response': '',
                        'success': False,
                        'error_message': AI_UNAVAILABLE
                    }).data, status=status.HTTP_503_SERVICE_UNAVAILABLE)

                response_serializer = AIAssistanceResponseSerializer({
                    'assistance_type': assistance_type,
                    'response': response,
                    'success': True
                })
                
                return Response(response_serializer.data)
                
            except Exception as e:
                logger.error(f"AI assistance error ({assistance_type}): {e}")
                response_serializer = AIAssistanceResponseSerializer({
                    'assistance_type': assistance_type,
                    'response': '',
                    'success': False,
                    'error_message': 'The assistant could not answer. Please try again.'
                })
                return Response(
                    response_serializer.data,
                    status=status.HTTP_500_INTERNAL_SERVER_ERROR
                )
        
        return Response(serializer.errors, status=status.HTTP_400_BAD_REQUEST)
    
    def _get_ai_response(self, assistance_type, content, context, difficulty):
        """Get AI response based on assistance type."""
        import json
        
        if assistance_type == 'code_explanation':
            return learning_ai.generate_exercise_explanation(content)
        elif assistance_type == 'error_help':
            return learning_ai.explain_error_message(content, context)
        elif assistance_type == 'hint_generation':
            return learning_ai.generate_hints_for_exercise(content, context)
        elif assistance_type == 'code_review':
            return learning_ai.review_student_code(content, context)
        elif assistance_type == 'exercise_generation':
            return learning_ai.create_exercise_from_concept(content, difficulty)
        elif assistance_type == 'contextual_chat':
            # Parse context for contextual chat
            try:
                context_data = json.loads(context) if context else {}
                # Valid JSON that is not an object (a list, a number).
                if not isinstance(context_data, dict):
                    context_data = {}
                exercise_context = context_data.get('exercise', {})
                student_code = context_data.get('student_code', '')
                conversation_history = context_data.get('conversation_history', [])
                return learning_ai.contextual_chat_response(
                    content, exercise_context, student_code, conversation_history
                )
            except json.JSONDecodeError:
                return learning_ai.contextual_chat_response(content)
        elif assistance_type == 'real_world_examples':
            industry_focus = context or 'general'
            return learning_ai.generate_real_world_examples(content, industry_focus)
        elif assistance_type == 'debugging_guidance':
            return learning_ai.generate_debugging_guidance(content, context, difficulty)
        elif assistance_type == 'struggle_analysis':
            # Parse context for struggle analysis
            try:
                context_data = json.loads(context) if context else {}
                # Valid JSON that is not an object (a list, a number).
                if not isinstance(context_data, dict):
                    context_data = {}
                time_spent = context_data.get('time_spent', 0)
                wrong_attempts = context_data.get('wrong_attempts', 0)
                code_attempts = context_data.get('code_attempts', [])
                exercise_data = context_data.get('exercise_data', {})
                return learning_ai.analyze_student_struggle(
                    exercise_data, time_spent, wrong_attempts, code_attempts
                )
            except json.JSONDecodeError:
                return "I'd be happy to help, but I need more information about what you're working on."
        else:
            raise ValueError(f"Invalid assistance type: {assistance_type}")


@method_decorator(ratelimit(key='user', rate='10/m', method='POST', block=True), name='post')
class ExerciseEvaluationView(APIView):
    """API view for exercise evaluation."""
    permission_classes = [permissions.IsAuthenticated]
    
    def post(self, request):
        """Evaluate exercise code submission."""
        if not isinstance(request.data, dict):
            return _body_must_be_an_object()
        code = request.data.get('code', '')
        exercise_data = request.data.get('exercise_data', {})

        if (
            not code or not isinstance(code, str)
            or not exercise_data or not isinstance(exercise_data, dict)
        ):
            return Response({
                'error': 'Code and exercise data are required'
            }, status=status.HTTP_400_BAD_REQUEST)
        
        if len(code) > 10000:
            return Response({
                'error': 'Code too long (max 10,000 characters)'
            }, status=status.HTTP_400_BAD_REQUEST)

        test_cases = exercise_data.get('test_cases', [])
        if not isinstance(test_cases, list) or not all(
            isinstance(case, dict) and isinstance(case.get('expected', ''), str)
            for case in test_cases
        ):
            return Response({
                'error': 'Test cases must be a list of objects with a text "expected" value'
            }, status=status.HTTP_400_BAD_REQUEST)

        if len(test_cases) > MAX_TEST_CASES:
            return Response({
                'error': f'Too many test cases (max {MAX_TEST_CASES})'
            }, status=status.HTTP_400_BAD_REQUEST)

        try:
            result = exercise_evaluator.evaluate_submission(code, exercise_data)
            return Response(result)
        except ExecutionUnavailable:
            return Response({
                'error': 'Code execution is not available right now.'
            }, status=status.HTTP_503_SERVICE_UNAVAILABLE)
        except Exception as e:
            logger.error(f"Exercise evaluation error: {e}")
            return Response({
                'error': 'Evaluation failed'
            }, status=status.HTTP_500_INTERNAL_SERVER_ERROR)