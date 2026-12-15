"""
Tests for middleware components.
Tests the query logging middleware.
"""

import time
from unittest.mock import patch

from django.contrib.auth import get_user_model
from django.http import HttpResponse
from django.test import RequestFactory, TestCase, override_settings

from apps.api.middleware.query_logger import QueryLoggingMiddleware

User = get_user_model()


class QueryLoggingMiddlewareTests(TestCase):
    """Test QueryLoggingMiddleware functionality."""

    def setUp(self):
        self.factory = RequestFactory()
        self.middleware = QueryLoggingMiddleware(get_response=lambda r: HttpResponse())

    @override_settings(DEBUG=True, QUERY_LOGGING_ENABLED=True)
    @patch("apps.api.middleware.query_logger.reset_queries")
    def test_process_request_resets_queries(self, mock_reset):
        """Test that process_request resets queries when enabled."""
        request = self.factory.get("/test/")

        self.middleware.process_request(request)

        # Should reset queries and set start time
        mock_reset.assert_called_once()
        self.assertTrue(hasattr(request, "_query_start_time"))

    @override_settings(DEBUG=False)
    @patch("apps.api.middleware.query_logger.reset_queries")
    def test_process_request_skips_when_debug_false(self, mock_reset):
        """Test that process_request skips when DEBUG=False."""
        request = self.factory.get("/test/")

        self.middleware.process_request(request)

        # Should not reset queries or set start time
        mock_reset.assert_not_called()
        self.assertFalse(hasattr(request, "_query_start_time"))

    @override_settings(DEBUG=True, QUERY_LOGGING_ENABLED=False)
    @patch("apps.api.middleware.query_logger.reset_queries")
    def test_process_request_skips_when_logging_disabled(self, mock_reset):
        """Test that process_request skips when logging disabled."""
        request = self.factory.get("/test/")

        self.middleware.process_request(request)

        mock_reset.assert_not_called()

    @override_settings(DEBUG=True, QUERY_LOGGING_ENABLED=True)
    @patch("apps.api.middleware.query_logger.connection")
    @patch("apps.api.middleware.query_logger.logger")
    def test_process_response_logs_queries(self, mock_logger, mock_connection):
        """Test that process_response logs query information."""
        request = self.factory.get("/test/")
        request._query_start_time = time.time() - 0.1  # 100ms ago
        response = HttpResponse()

        # Mock queries
        mock_connection.queries = [
            {"time": "0.015", "sql": "SELECT * FROM users WHERE id = 1"},
            {"time": "0.023", "sql": "SELECT * FROM courses WHERE published = true"},
        ]

        self.middleware.process_response(request, response)

        # Should log query information
        self.assertTrue(mock_logger.info.called)
        log_message = mock_logger.info.call_args[0][0]
        self.assertIn("Total queries: 2", log_message)
        self.assertIn("Query time:", log_message)

    @override_settings(DEBUG=True, QUERY_LOGGING_ENABLED=True)
    @patch("apps.api.middleware.query_logger.connection")
    @patch("apps.api.middleware.query_logger.logger")
    def test_process_response_detects_slow_queries(self, mock_logger, mock_connection):
        """Test that slow queries are detected and logged."""
        request = self.factory.get("/test/")
        request._query_start_time = time.time()
        response = HttpResponse()

        # Mock slow query (>50ms)
        mock_connection.queries = [
            {"time": "0.075", "sql": "SELECT * FROM users JOIN courses ON ..."},
        ]

        self.middleware.process_response(request, response)

        log_message = mock_logger.info.call_args[0][0]
        self.assertIn("SLOW QUERIES", log_message)
        self.assertIn("75.0ms", log_message)

    @override_settings(DEBUG=True, QUERY_LOGGING_ENABLED=True)
    @patch("apps.api.middleware.query_logger.connection")
    @patch("apps.api.middleware.query_logger.logger")
    def test_process_response_detects_n_plus_1_queries(self, mock_logger, mock_connection):
        """Test that N+1 queries are detected."""
        request = self.factory.get("/test/")
        request._query_start_time = time.time()
        response = HttpResponse()

        # Mock N+1 queries (15 similar queries)
        similar_queries = [
            {"time": "0.005", "sql": f"SELECT * FROM courses WHERE id = {i}"} for i in range(15)
        ]
        mock_connection.queries = similar_queries

        self.middleware.process_response(request, response)

        log_message = mock_logger.info.call_args[0][0]
        self.assertIn("POTENTIAL N+1 QUERIES", log_message)

    @override_settings(DEBUG=True, QUERY_LOGGING_ENABLED=True)
    @patch("apps.api.middleware.query_logger.connection")
    @patch("apps.api.middleware.query_logger.logger")
    def test_process_response_performance_rating_good(self, mock_logger, mock_connection):
        """Test good performance rating."""
        request = self.factory.get("/test/")
        request._query_start_time = time.time()
        response = HttpResponse()

        # Mock few queries, all fast
        mock_connection.queries = [
            {"time": "0.005", "sql": "SELECT * FROM users WHERE id = 1"},
            {"time": "0.008", "sql": "SELECT * FROM courses"},
        ]

        self.middleware.process_response(request, response)

        log_message = mock_logger.info.call_args[0][0]
        self.assertIn("✅ GOOD", log_message)

    @override_settings(DEBUG=True, QUERY_LOGGING_ENABLED=True)
    @patch("apps.api.middleware.query_logger.connection")
    @patch("apps.api.middleware.query_logger.logger")
    def test_process_response_performance_rating_warning(self, mock_logger, mock_connection):
        """Test warning performance rating for high query count."""
        request = self.factory.get("/test/")
        request._query_start_time = time.time()
        response = HttpResponse()

        # Mock many queries (>20)
        mock_connection.queries = [
            {"time": "0.005", "sql": f"SELECT * FROM table WHERE id = {i}"} for i in range(25)
        ]

        self.middleware.process_response(request, response)

        log_message = mock_logger.info.call_args[0][0]
        self.assertIn("WARNING: High query count", log_message)

    @override_settings(DEBUG=True, QUERY_LOGGING_ENABLED=True)
    @patch("apps.api.middleware.query_logger.connection")
    @patch("apps.api.middleware.query_logger.logger")
    def test_process_response_performance_rating_poor(self, mock_logger, mock_connection):
        """Test poor performance rating for very high query count."""
        request = self.factory.get("/test/")
        request._query_start_time = time.time()
        response = HttpResponse()

        # Mock too many queries (>50)
        mock_connection.queries = [
            {"time": "0.005", "sql": f"SELECT * FROM table WHERE id = {i}"} for i in range(55)
        ]

        self.middleware.process_response(request, response)

        log_message = mock_logger.info.call_args[0][0]
        self.assertIn("❌ POOR", log_message)

    @override_settings(DEBUG=False)
    @patch("apps.api.middleware.query_logger.logger")
    def test_process_response_skips_when_debug_false(self, mock_logger):
        """Test that process_response skips when DEBUG=False."""
        request = self.factory.get("/test/")
        response = HttpResponse()

        result = self.middleware.process_response(request, response)

        # Should not log anything
        mock_logger.info.assert_not_called()
        self.assertEqual(result, response)

    def test_detect_similar_queries(self):
        """Test similar query detection logic."""
        queries = [
            {"sql": "SELECT * FROM users WHERE id = 1"},
            {"sql": "SELECT * FROM users WHERE id = 2"},
            {"sql": "SELECT * FROM users WHERE id = 3"},
            {"sql": "SELECT * FROM users WHERE id = 4"},
            {"sql": "SELECT * FROM users WHERE id = 5"},
            {"sql": "SELECT * FROM users WHERE id = 6"},
            {"sql": "SELECT * FROM users WHERE id = 7"},
            {"sql": "SELECT * FROM users WHERE id = 8"},
            {"sql": "SELECT * FROM users WHERE id = 9"},
            {"sql": "SELECT * FROM users WHERE id = 10"},
            {"sql": "SELECT * FROM users WHERE id = 11"},
        ]

        similar = self.middleware._detect_similar_queries(queries)

        # Should detect the pattern (>10 similar queries)
        self.assertGreater(len(similar), 0)
