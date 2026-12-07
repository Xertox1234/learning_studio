"""Tests for the channel layer's Redis address."""

from channels_redis.utils import decode_hosts  # type: ignore[import-untyped]
from django.test import SimpleTestCase

from learning_community.settings.base import channel_layer_hosts


class ChannelLayerHostsTests(SimpleTestCase):
    def test_redis_url_wins_when_set(self) -> None:
        url = "redis://:secret@redis:6379/0"
        hosts = channel_layer_hosts(url, "127.0.0.1", 6379)
        self.assertEqual(hosts, [url])
        # channels_redis opens a string host with from_url, password included.
        self.assertEqual(decode_hosts(hosts), [{"address": url}])

    def test_host_and_port_without_a_url(self) -> None:
        self.assertEqual(channel_layer_hosts("", "cache", 6380), [("cache", 6380)])
