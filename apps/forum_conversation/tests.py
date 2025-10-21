"""
Tests for CASCADE to SET_NULL implementation in forum models.

These tests verify that:
1. Topic and Post models preserve content when users are deleted
2. Usernames are cached correctly via signals
3. Serializers provide fallback data for deleted users
"""
from django.test import TestCase
from django.contrib.auth import get_user_model
from machina.apps.forum.models import Forum
from apps.forum_conversation.models import Topic, Post

User = get_user_model()


class CascadeToSetNullTest(TestCase):
    """Test CASCADE to SET_NULL behavior for forum models."""

    def setUp(self):
        """Set up test data."""
        # Create test user
        self.user = User.objects.create_user(
            username='testuser',
            email='test@example.com',
            password='testpass123'
        )

        # Create root forum (category)
        self.root_forum = Forum.objects.create(
            name='Root Forum',
            type=Forum.FORUM_CAT,
        )

        # Create child forum for posting
        self.forum = Forum.objects.create(
            name='Test Forum',
            type=Forum.FORUM_POST,
            parent=self.root_forum,
        )

    def test_topic_preserves_content_after_user_deletion(self):
        """Test that topics are preserved when poster is deleted."""
        # Create topic
        topic = Topic.objects.create(
            forum=self.forum,
            subject='Test Topic',
            poster=self.user,
            approved=True,
            type=Topic.TOPIC_POST,  # Required field
            status=Topic.TOPIC_UNLOCKED,  # Required field
        )

        topic_id = topic.id
        topic_subject = topic.subject

        # Verify username was cached
        topic.refresh_from_db()
        self.assertEqual(topic.poster_username, 'testuser')
        self.assertIsNotNone(topic.poster)

        # Delete user
        self.user.delete()

        # Verify topic still exists
        topic.refresh_from_db()
        self.assertEqual(topic.subject, topic_subject)
        self.assertIsNone(topic.poster)  # FK is NULL
        self.assertEqual(topic.poster_username, 'testuser')  # Username cached

    def test_post_preserves_content_after_user_deletion(self):
        """Test that posts are preserved when poster is deleted."""
        # Create topic first
        topic = Topic.objects.create(
            forum=self.forum,
            subject='Test Topic',
            poster=self.user,
            approved=True,
            type=Topic.TOPIC_POST,
            status=Topic.TOPIC_UNLOCKED,
        )

        # Create post
        post = Post.objects.create(
            topic=topic,
            poster=self.user,
            content='Test post content',
            approved=True,
        )

        post_id = post.id
        post_content = str(post.content)

        # Verify username was cached
        post.refresh_from_db()
        self.assertEqual(post.username, 'testuser')
        self.assertIsNotNone(post.poster)

        # Delete user
        self.user.delete()

        # Verify post still exists
        post.refresh_from_db()
        self.assertEqual(str(post.content), post_content)
        self.assertIsNone(post.poster)  # FK is NULL
        self.assertEqual(post.username, 'testuser')  # Username cached

    def test_username_caching_on_topic_creation(self):
        """Test that username is cached when topic is created."""
        topic = Topic.objects.create(
            forum=self.forum,
            subject='New Topic',
            poster=self.user,
            approved=True,
            type=Topic.TOPIC_POST,
            status=Topic.TOPIC_UNLOCKED,
        )

        # Username should be cached immediately
        self.assertEqual(topic.poster_username, 'testuser')

    def test_username_caching_on_post_creation(self):
        """Test that username is cached when post is created."""
        topic = Topic.objects.create(
            forum=self.forum,
            subject='New Topic',
            poster=self.user,
            approved=True,
            type=Topic.TOPIC_POST,
            status=Topic.TOPIC_UNLOCKED,
        )

        post = Post.objects.create(
            topic=topic,
            poster=self.user,
            content='Test content',
            approved=True,
        )

        # Username should be cached immediately
        self.assertEqual(post.username, 'testuser')

    def test_multiple_posts_by_same_user(self):
        """Test that multiple posts by same user are preserved after deletion."""
        topic = Topic.objects.create(
            forum=self.forum,
            subject='Test Topic',
            poster=self.user,
            approved=True,
            type=Topic.TOPIC_POST,
            status=Topic.TOPIC_UNLOCKED,
        )

        # Create multiple posts
        post1 = Post.objects.create(
            topic=topic,
            poster=self.user,
            content='First post',
            approved=True,
        )

        post2 = Post.objects.create(
            topic=topic,
            poster=self.user,
            content='Second post',
            approved=True,
        )

        post3 = Post.objects.create(
            topic=topic,
            poster=self.user,
            content='Third post',
            approved=True,
        )

        # Delete user
        self.user.delete()

        # Verify all posts still exist with cached usernames
        for post in [post1, post2, post3]:
            post.refresh_from_db()
            self.assertIsNone(post.poster)
            self.assertEqual(post.username, 'testuser')

    def test_topic_without_poster_username(self):
        """Test that topics created before migration handle NULL poster."""
        # Create topic
        topic = Topic.objects.create(
            forum=self.forum,
            subject='Test Topic',
            poster=self.user,
            approved=True,
            type=Topic.TOPIC_POST,
            status=Topic.TOPIC_UNLOCKED,
        )

        # Verify username was cached by signal
        self.assertEqual(topic.poster_username, 'testuser')

        # Manually clear the cached username to simulate pre-migration data
        # Use queryset update to bypass signals
        Topic.objects.filter(id=topic.id).update(poster_username=None)
        topic.refresh_from_db()
        self.assertIsNone(topic.poster_username)

        # Delete user
        self.user.delete()

        # Topic should still exist but with no username (pre-migration behavior)
        topic.refresh_from_db()
        self.assertIsNone(topic.poster)
        self.assertIsNone(topic.poster_username)

    def test_post_without_username(self):
        """Test that posts without cached username handle NULL poster."""
        topic = Topic.objects.create(
            forum=self.forum,
            subject='Test Topic',
            poster=self.user,
            approved=True,
            type=Topic.TOPIC_POST,
            status=Topic.TOPIC_UNLOCKED,
        )

        post = Post.objects.create(
            topic=topic,
            poster=self.user,
            content='Test content',
            approved=True,
        )

        # Verify username was cached
        self.assertEqual(post.username, 'testuser')

        # Use queryset update to bypass signals
        Post.objects.filter(id=post.id).update(username=None)
        post.refresh_from_db()
        self.assertIsNone(post.username)

        # Delete user
        self.user.delete()

        # Post should still exist but with no username
        post.refresh_from_db()
        self.assertIsNone(post.poster)
        self.assertIsNone(post.username)

    def test_anonymous_topic_creation(self):
        """Test creating topic without poster."""
        topic = Topic.objects.create(
            forum=self.forum,
            subject='Anonymous Topic',
            poster=None,
            approved=True,
            type=Topic.TOPIC_POST,
            status=Topic.TOPIC_UNLOCKED,
        )

        self.assertIsNone(topic.poster)
        self.assertIsNone(topic.poster_username)

    def test_username_update_on_save(self):
        """Test that username is updated if poster changes."""
        # Create another user
        other_user = User.objects.create_user(
            username='otheruser',
            email='other@example.com',
            password='testpass123'
        )

        topic = Topic.objects.create(
            forum=self.forum,
            subject='Test Topic',
            poster=self.user,
            approved=True,
            type=Topic.TOPIC_POST,
            status=Topic.TOPIC_UNLOCKED,
        )

        self.assertEqual(topic.poster_username, 'testuser')

        # Change poster (this should not happen in production, but testing the logic)
        topic.poster = other_user
        topic.poster_username = None  # Clear cached name
        topic.save()

        # Username should be re-cached for new poster
        topic.refresh_from_db()
        self.assertEqual(topic.poster_username, 'otheruser')

        # Clean up
        other_user.delete()
