from datetime import datetime, timezone
from io import BytesIO
import os
import unittest
from unittest.mock import patch, call
from urllib.error import HTTPError
import publish

NOW=datetime(2026,12,21,8,0,tzinfo=timezone.utc)

class PublishTests(unittest.TestCase):
    def test_server_retry_seconds(self):
        self.assertEqual(publish.backoff("Retry-After: 27",9,now=NOW),28)
        self.assertEqual(publish.backoff("",0,header="140",now=NOW),141)

    def test_server_date(self):
        self.assertEqual(publish.backoff("status 429: Please try again after Mon, 21 Dec 2026 08:04:30 GMT and see docs",0,now=NOW),271)
        self.assertEqual(publish.backoff("Retry-After: Mon, 21 Dec 2026 08:00:30 GMT",0,header="120",now=NOW),121)
        self.assertEqual(publish.backoff("",0,header="Mon, 21 Dec 2026 07:59:30 GMT",now=NOW),1)

    def test_fallback_is_conservative(self):
        self.assertEqual(publish.backoff("429 Too Many Requests",0,now=NOW),60)
        self.assertEqual(publish.backoff("429 Too Many Requests",1,now=NOW),120)

    def test_no_retry_earlier_than_limit(self):
        import time
        with self.assertRaises(RuntimeError): publish.pause(600,time.monotonic()+300)

    def test_partial_rate_limit_resumes_without_republishing(self):
        states=[False,False,True,False,True,True]
        with patch.object(publish,"registry_state",side_effect=states), patch.object(publish,"acquire_token",side_effect=["token-a","token-b"]), patch.object(publish,"revoke_token") as revoke, patch.object(publish,"pause") as pause, patch.object(publish,"cargo_publish",side_effect=[(101,"HTTP 429 Too Many Requests\nRetry-After: 120"),(0,"ok")]) as cargo:
            publish.publish(".",{"foo":"1","bar":"2"},dry_run=False,deadline=float("inf"))
            self.assertEqual(cargo.call_args_list,[call(".",["foo","bar"],dry_run=False,token="token-a"),call(".",["bar"],dry_run=False,token="token-b")])
            self.assertEqual(pause.call_args.args[0],121)
            self.assertEqual(revoke.call_args_list,[call("token-a"),call("token-b")])

    def test_success_waits_for_index_without_reuploading(self):
        versions = {"foo": "1", "bar": "2"}
        states = [False, False, True, False, False, True]
        with patch.object(publish, "registry_state", side_effect=states) as index, patch.object(publish, "acquire_token", return_value="token") as mint, patch.object(publish, "revoke_token") as revoke, patch.object(publish, "pause") as pause, patch.object(publish, "cargo_publish", return_value=(0, "ok")) as cargo:
            publish.publish(".", versions, dry_run=False, deadline=float("inf"))
            cargo.assert_called_once_with(".", ["foo", "bar"], dry_run=False, token="token")
            mint.assert_called_once()
            revoke.assert_called_once_with("token")
            self.assertEqual([c.args[:2] for c in index.call_args_list], [("foo", "1"), ("bar", "2"), ("foo", "1"), ("bar", "2"), ("bar", "2"), ("bar", "2")])
            self.assertEqual([c.args[0] for c in pause.call_args_list], [5, 10])

    def test_success_index_never_appears_stops_safely(self):
        with patch.object(publish, "registry_state", return_value=False) as index, patch.object(publish, "acquire_token", return_value="token") as mint, patch.object(publish, "revoke_token") as revoke, patch.object(publish, "pause") as pause, patch.object(publish, "cargo_publish", return_value=(0, "ok")) as cargo:
            with self.assertRaisesRegex(RuntimeError, r"index has not confirmed foo@1"):
                publish.publish(".", {"foo": "1"}, dry_run=False, deadline=float("inf"))
            cargo.assert_called_once()
            mint.assert_called_once()
            revoke.assert_called_once()
            self.assertEqual(index.call_count, 9)
            self.assertEqual([c.args[0] for c in pause.call_args_list], [5, 10, 20, 40, 60, 60, 60])

    def test_success_index_wait_respects_remaining_budget(self):
        with patch.object(publish.time, "monotonic", return_value=0), patch.object(publish, "registry_state", return_value=False) as index, patch.object(publish, "pause") as pause:
            with self.assertRaisesRegex(RuntimeError, "resume the same versions"):
                publish.wait_for_index({"foo": "1"}, 4)
            index.assert_called_once_with("foo", "1", 4)
            pause.assert_not_called()

    def test_success_index_poll_honors_retry_after(self):
        rate_limit = HTTPError(publish.index_url("foo"), 429, "Too Many Requests", {"Retry-After": "120"}, BytesIO())
        visible = BytesIO(b'{"vers":"1","yanked":false}\n')
        with patch.object(publish.OPENER, "open", side_effect=[rate_limit, visible]) as request, patch.object(publish, "pause") as pause:
            publish.wait_for_index({"foo": "1"}, float("inf"))
            self.assertEqual(request.call_count, 2)
            self.assertEqual([c.args[0] for c in pause.call_args_list], [121])

    def test_success_index_yanked_error_is_not_retried(self):
        with patch.object(publish, "registry_state", side_effect=RuntimeError("foo@1 is yanked")) as index, patch.object(publish, "pause") as pause:
            with self.assertRaisesRegex(RuntimeError, "is yanked"):
                publish.wait_for_index({"foo": "1"}, float("inf"))
            index.assert_called_once()
            pause.assert_not_called()

    def test_non_rate_limit_failure_does_not_retry(self):
        with patch.object(publish,"registry_state",return_value=False), patch.object(publish,"acquire_token",return_value="token"), patch.object(publish,"revoke_token") as revoke, patch.object(publish,"pause") as pause, patch.object(publish,"cargo_publish",return_value=(101,"compile error at line 429")) as cargo:
            with self.assertRaisesRegex(RuntimeError,"non-rate-limit"): publish.publish(".",{"foo":"1"},dry_run=False,deadline=float("inf"))
            cargo.assert_called_once();pause.assert_not_called();revoke.assert_called_once()

    def test_dry_run_never_mints_token(self):
        with patch.object(publish,"registry_state",return_value=False), patch.object(publish,"acquire_token") as mint, patch.object(publish,"cargo_publish",return_value=(0,"ok")):
            publish.publish(".",{"foo":"1"},dry_run=True,deadline=float("inf"))
            mint.assert_not_called()

    def test_token_not_passed_to_child_except_temporary_cargo_token(self):
        with patch.dict(os.environ,{"ACTIONS_ID_TOKEN_REQUEST_TOKEN":"oidc","CARGO_REGISTRY_TOKEN":"permanent"}):
            self.assertNotIn("ACTIONS_ID_TOKEN_REQUEST_TOKEN",publish.clean_env("short"))
            self.assertNotIn("CARGO_REGISTRY_TOKEN",publish.clean_env())
            self.assertEqual(publish.clean_env("short")["CARGO_REGISTRY_TOKEN"],"short")

    def test_index_paths(self):
        self.assertTrue(publish.index_url("Yog-CLI").endswith("/yo/g-/yog-cli"))
        self.assertTrue(publish.index_url("Foo").endswith("/3/f/foo"))

if __name__=="__main__": unittest.main()
