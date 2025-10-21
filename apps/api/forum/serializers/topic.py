"""
Topic serializers for topic list, detail, and create operations.
"""
from rest_framework import serializers
from machina.apps.forum_conversation.models import Topic, Post
from .user import UserSerializer
from .forum import ForumSerializer


class TopicSerializer(serializers.ModelSerializer):
    """Basic topic serializer."""
    poster = serializers.SerializerMethodField()
    forum = ForumSerializer(read_only=True)
    is_locked = serializers.SerializerMethodField()

    class Meta:
        model = Topic
        fields = [
            'id',
            'subject',
            'slug',
            'forum',
            'poster',
            'approved',
            'is_locked',
            'type',
            'status',
            'created',
            'updated',
        ]
        read_only_fields = fields

    def get_poster(self, obj):
        """
        Get poster information with fallback for deleted users.

        Flow:
        1. If poster FK exists → return full user data
        2. If poster is None but poster_username exists → return cached username (deleted user)
        3. Otherwise → return None (anonymous topic)
        """
        if obj.poster:
            return UserSerializer(obj.poster, context=self.context).data
        elif obj.poster_username:
            # Deleted user - return minimal info with cached username
            return {
                'id': None,
                'username': obj.poster_username,
                'avatar': None,
                'trust_level': {'level': 0, 'name': 'Deleted User', 'can_moderate': False},
                'is_staff': False,
            }
        return None

    def get_is_locked(self, obj):
        """Check if topic is locked."""
        return obj.status == Topic.TOPIC_LOCKED


class TopicListSerializer(serializers.ModelSerializer):
    """Serializer for topic lists with statistics."""
    poster = serializers.SerializerMethodField()
    last_post_info = serializers.SerializerMethodField()
    stats = serializers.SerializerMethodField()
    is_pinned = serializers.SerializerMethodField()
    is_locked = serializers.SerializerMethodField()

    class Meta:
        model = Topic
        fields = [
            'id',
            'subject',
            'slug',
            'poster',
            'created',
            'updated',
            'last_post_on',
            'views_count',
            'posts_count',
            'is_pinned',
            'is_locked',
            'approved',
            'type',
            'last_post_info',
            'stats',
        ]
        read_only_fields = fields

    def get_poster(self, obj):
        """Get poster information with fallback for deleted users."""
        if obj.poster:
            return UserSerializer(obj.poster, context=self.context).data
        elif obj.poster_username:
            return {
                'id': None,
                'username': obj.poster_username,
                'avatar': None,
                'trust_level': {'level': 0, 'name': 'Deleted User', 'can_moderate': False},
                'is_staff': False,
            }
        return None

    def get_last_post_info(self, obj):
        """Get information about the last post in this topic."""
        if obj.last_post:
            # Get poster info with fallback for deleted users
            poster_data = None
            if obj.last_post.poster:
                poster_data = UserSerializer(obj.last_post.poster, context=self.context).data
            elif obj.last_post.username:
                # Deleted user - use cached username from Post model
                poster_data = {
                    'id': None,
                    'username': obj.last_post.username,
                    'avatar': None,
                    'trust_level': {'level': 0, 'name': 'Deleted User', 'can_moderate': False},
                    'is_staff': False,
                }

            return {
                'id': obj.last_post.id,
                'poster': poster_data,
                'created': obj.last_post.created,
            }
        return None

    def get_stats(self, obj):
        """Get topic statistics."""
        return {
            'views': obj.views_count,
            'posts': obj.posts_count,
            'participants': self._get_participants_count(obj),
        }

    def get_is_pinned(self, obj):
        """Check if topic is pinned."""
        return obj.type in [Topic.TOPIC_STICKY, Topic.TOPIC_ANNOUNCE]

    def get_is_locked(self, obj):
        """Check if topic is locked."""
        return obj.status == Topic.TOPIC_LOCKED

    def _get_participants_count(self, topic):
        """Count unique participants in the topic."""
        return Post.objects.filter(
            topic=topic,
            approved=True
        ).values('poster').distinct().count()


class TopicDetailSerializer(serializers.ModelSerializer):
    """Detailed topic serializer with all fields and relationships."""
    poster = serializers.SerializerMethodField()
    forum = ForumSerializer(read_only=True)
    subscribers = serializers.SerializerMethodField()
    is_subscribed = serializers.SerializerMethodField()
    permissions = serializers.SerializerMethodField()
    is_locked = serializers.SerializerMethodField()

    class Meta:
        model = Topic
        fields = [
            'id',
            'subject',
            'slug',
            'forum',
            'poster',
            'approved',
            'is_locked',
            'type',
            'status',
            'created',
            'updated',
            'last_post_on',
            'views_count',
            'posts_count',
            'subscribers',
            'is_subscribed',
            'permissions',
        ]
        read_only_fields = fields

    def get_poster(self, obj):
        """Get poster information with fallback for deleted users."""
        if obj.poster:
            return UserSerializer(obj.poster, context=self.context).data
        elif obj.poster_username:
            return {
                'id': None,
                'username': obj.poster_username,
                'avatar': None,
                'trust_level': {'level': 0, 'name': 'Deleted User', 'can_moderate': False},
                'is_staff': False,
            }
        return None

    def get_subscribers(self, obj):
        """Get count of users subscribed to this topic."""
        return obj.subscribers.count()

    def get_is_subscribed(self, obj):
        """Check if current user is subscribed to this topic."""
        request = self.context.get('request')
        if request and request.user.is_authenticated:
            return obj.subscribers.filter(id=request.user.id).exists()
        return False

    def get_is_locked(self, obj):
        """Check if topic is locked."""
        return obj.status == Topic.TOPIC_LOCKED

    def get_permissions(self, obj):
        """Get user's permissions for this topic."""
        request = self.context.get('request')
        if not request or not request.user.is_authenticated:
            return {
                'can_reply': False,
                'can_edit': False,
                'can_delete': False,
                'can_lock': False,
                'can_pin': False,
                'can_move': False,
            }

        user = request.user
        is_moderator = user.is_staff or user.is_superuser or (
            hasattr(user, 'trust_level') and user.trust_level.level >= 3
        )
        is_author = obj.poster == user

        return {
            'can_reply': obj.status != Topic.TOPIC_LOCKED or is_moderator,
            'can_edit': is_author or is_moderator,
            'can_delete': is_author or is_moderator,
            'can_lock': is_moderator,
            'can_pin': is_moderator,
            'can_move': is_moderator,
        }


class TopicCreateSerializer(serializers.ModelSerializer):
    """Serializer for creating new topics."""
    forum_id = serializers.IntegerField(write_only=True)
    first_post_content = serializers.CharField(write_only=True)

    class Meta:
        model = Topic
        fields = [
            'subject',
            'forum_id',
            'first_post_content',
            'type',
        ]

    def validate_forum_id(self, value):
        """Validate that the forum exists and user can post to it."""
        from machina.apps.forum.models import Forum
        from machina.apps.forum_permission.models import UserForumPermission, GroupForumPermission, ForumPermission

        try:
            forum = Forum.objects.get(id=value, type=Forum.FORUM_POST)
        except Forum.DoesNotExist:
            raise serializers.ValidationError("Forum not found or is not a post forum.")

        # Check forum permissions
        request = self.context.get('request')
        if not request or not request.user:
            raise serializers.ValidationError("Authentication required")

        user = request.user

        # Staff and superusers always have permission
        if user.is_staff or user.is_superuser:
            return value

        # Check if user has 'can_start_new_topics' permission for this forum
        try:
            permission = ForumPermission.objects.get(codename='can_start_new_topics')

            # Check user-specific permissions
            user_perm = UserForumPermission.objects.filter(
                permission=permission,
                forum=forum,
                user=user,
                has_perm=True
            ).exists()

            if user_perm:
                return value

            # Check group permissions
            user_groups = user.groups.all()
            group_perm = GroupForumPermission.objects.filter(
                permission=permission,
                forum=forum,
                group__in=user_groups,
                has_perm=True
            ).exists()

            if group_perm:
                return value

            # No permission found
            raise serializers.ValidationError(
                "You don't have permission to create topics in this forum"
            )

        except ForumPermission.DoesNotExist:
            # If permission doesn't exist, deny access
            raise serializers.ValidationError(
                "Forum permission system is not properly configured"
            )

    def validate_subject(self, value):
        """Validate topic subject."""
        if len(value.strip()) < 3:
            raise serializers.ValidationError("Subject must be at least 3 characters long.")
        if len(value) > 255:
            raise serializers.ValidationError("Subject cannot exceed 255 characters.")
        return value.strip()

    def validate_first_post_content(self, value):
        """Validate first post content."""
        if len(value.strip()) < 10:
            raise serializers.ValidationError("Post content must be at least 10 characters long.")
        return value.strip()

    def create(self, validated_data):
        """Create topic with first post."""
        from machina.apps.forum.models import Forum

        forum_id = validated_data.pop('forum_id')
        first_post_content = validated_data.pop('first_post_content')
        forum = Forum.objects.get(id=forum_id)

        # Set poster from request user
        request = self.context.get('request')
        validated_data['poster'] = request.user
        validated_data['forum'] = forum

        # Create topic
        topic = Topic.objects.create(**validated_data)

        # Determine if post needs moderation based on trust level
        user = request.user
        approved = True  # Default for trusted users

        if not user.is_staff and not user.is_superuser:
            # Check user's trust level
            if hasattr(user, 'trust_level'):
                # TL0 users need moderation
                if user.trust_level.level == 0:
                    approved = False
            else:
                # No trust level = treat as TL0
                approved = False

        # Create first post
        Post.objects.create(
            topic=topic,
            poster=request.user,
            content=first_post_content,
            approved=approved,
        )

        # Update forum trackers
        forum.update_trackers()
        forum.save()

        return topic
