#!/usr/bin/env python3
"""
Secure Python Code Execution Script
Runs student code in an isolated environment with safety restrictions.
"""

import json
import os
import resource
import signal
import subprocess  # nosec B404  # fixed-argv harness child, no shell
import sys
import time
import traceback
from contextlib import redirect_stderr, redirect_stdout
from io import StringIO

# Environment variables carrying the learner's code and the exercise's test
# cases. The in-process restrictions below are escapable (CPython cannot
# sandbox itself; the Docker container is the boundary), so the structure
# here matters more than the restrictions:
#
# - The supervisor process (main) NEVER executes learner code. It holds the
#   test cases, including expected outputs.
# - Learner code runs only in child subprocesses (LS_CHILD=run|test) whose
#   environment contains neither CODE nor TEST_CASES, and which receive
#   their payload on stdin. Frame-walking from learner code therefore
#   reaches only the child's own payload — never expected outputs.
# - On Linux the supervisor first re-execs itself with a clean environment
#   (payload handed over on a memfd), because the initial environment block
#   stays readable via /proc/self/environ even after unsetenv.
# - Test grading is computed by the supervisor: a test child returns only
#   the test code's raw captured stdout, never a pass/fail verdict, so
#   there is no verdict format for learner code to forge.
SENSITIVE_ENV_VARS = ("CODE", "TEST_CASES")
CHILD_ENV = "LS_CHILD"

# The most characters of stdout, of stderr and of one test's output that a
# result carries, marker included. As JSON a character takes up to 12 bytes;
# MAX_RESULT_BYTES in apps/learning/docker_executor.py has to leave room.
MAX_OUTPUT_CHARS = 50_000
TRUNCATION_MARKER = "\n[output truncated: the program printed too much to show]\n"


def cap_output(text):
    """Cut text to MAX_OUTPUT_CHARS, saying so at the end if it was cut."""
    if len(text) <= MAX_OUTPUT_CHARS:
        return text
    return text[: MAX_OUTPUT_CHARS - len(TRUNCATION_MARKER)] + TRUNCATION_MARKER


class CappedOutput(StringIO):
    """Captures prints, but holds no more than one character over the cap."""

    def write(self, text):
        room = MAX_OUTPUT_CHARS + 1 - self.tell()
        if room > 0:
            super().write(text[:room])
        return len(text)

    def getvalue(self):
        return cap_output(super().getvalue())


def _pop_sensitive_env():
    """Remove CODE/TEST_CASES from this process's environment."""
    for name in SENSITIVE_ENV_VARS:
        os.environ.pop(name, None)


class CodeExecutionError(Exception):
    """Custom exception for code execution errors."""

    pass


class SecurityError(Exception):
    """Custom exception for security violations."""

    pass


class CodeExecutor:
    """Secure code executor with safety restrictions."""

    def __init__(self, time_limit=30, memory_limit=128 * 1024 * 1024):  # 128MB
        self.time_limit = time_limit
        self.memory_limit = memory_limit
        self.restricted_imports = {
            "os",
            "sys",
            "subprocess",
            "socket",
            "urllib",
            "requests",
            "importlib",
            "__import__",
            "exec",
            "eval",
            "compile",
            "open",
            "file",
            "input",
            "raw_input",
            "execfile",
            "reload",
            "vars",
            "locals",
            "globals",
            "dir",
            "multiprocessing",
            "threading",
            "thread",
            "ctypes",
            "platform",
            "tempfile",
            "shutil",
            "pickle",
            "marshal",
            "shelve",
            "dbm",
        }

    def setup_security(self):
        """Set up security restrictions."""
        # Set memory limit
        resource.setrlimit(resource.RLIMIT_AS, (self.memory_limit, self.memory_limit))

        # Set CPU time limit
        resource.setrlimit(resource.RLIMIT_CPU, (self.time_limit, self.time_limit))

        # Limit number of processes
        resource.setrlimit(resource.RLIMIT_NPROC, (10, 10))

        # Limit file size
        resource.setrlimit(resource.RLIMIT_FSIZE, (1024 * 1024, 1024 * 1024))  # 1MB

    def validate_code(self, code):
        """Validate code for security issues."""
        dangerous_patterns = [
            "import os",
            "import sys",
            "import subprocess",
            "import socket",
            "from os",
            "from sys",
            "from subprocess",
            "from socket",
            "__import__",
            "exec(",
            "eval(",
            "compile(",
            "open(",
            "file(",
            "input(",
            "raw_input(",
            "globals(",
            "locals(",
            "vars(",
            "dir(",
            "getattr(",
            "setattr(",
            "delattr(",
            "hasattr(",
            "reload(",
            "execfile(",
            "\\x",
            "chr(",
            "ord(",
            "while True:",
            "for i in range(99999",
        ]

        code_lower = code.lower()
        for pattern in dangerous_patterns:
            if pattern in code_lower:
                raise SecurityError(f"Restricted pattern detected: {pattern}")

        # Check for infinite loops (basic detection)
        lines = code.split("\n")
        for line in lines:
            line = line.strip()
            if line.startswith("while") and "True" in line and ":" in line:
                if "break" not in code:
                    raise SecurityError("Potential infinite loop detected")

    def create_safe_environment(self):
        """Create a safe execution environment."""
        safe_builtins = {
            "abs": abs,
            "all": all,
            "any": any,
            "bin": bin,
            "bool": bool,
            "bytearray": bytearray,
            "bytes": bytes,
            "chr": chr,
            "complex": complex,
            "dict": dict,
            "divmod": divmod,
            "enumerate": enumerate,
            "filter": filter,
            "float": float,
            "format": format,
            "frozenset": frozenset,
            "hex": hex,
            "int": int,
            "isinstance": isinstance,
            "issubclass": issubclass,
            "len": len,
            "list": list,
            "map": map,
            "max": max,
            "min": min,
            "oct": oct,
            "ord": ord,
            "pow": pow,
            "print": print,
            "range": range,
            "repr": repr,
            "reversed": reversed,
            "round": round,
            "set": set,
            "slice": slice,
            "sorted": sorted,
            "str": str,
            "sum": sum,
            "tuple": tuple,
            "type": type,
            "zip": zip,
            # Math functions
            "__import__": self.safe_import,
        }

        # Allow specific safe modules
        safe_modules = {
            "math": __import__("math"),
            "random": __import__("random"),
            "datetime": __import__("datetime"),
            "collections": __import__("collections"),
            "itertools": __import__("itertools"),
            "functools": __import__("functools"),
            "operator": __import__("operator"),
            "string": __import__("string"),
            "re": __import__("re"),
            "json": __import__("json"),
        }

        return {
            "__builtins__": safe_builtins,
            "__name__": "__main__",
            "__doc__": None,
            **safe_modules,
        }

    def safe_import(self, name, *args, **kwargs):
        """Safe import function that only allows specific modules."""
        allowed_modules = {
            "math",
            "random",
            "datetime",
            "collections",
            "itertools",
            "functools",
            "operator",
            "string",
            "re",
            "json",
        }

        if name not in allowed_modules:
            raise SecurityError(f"Import of module '{name}' is not allowed")

        return __import__(name, *args, **kwargs)

    def timeout_handler(self, signum, frame):
        """Handle timeout signal."""
        raise CodeExecutionError("Code execution timed out")

    def execute_code(self, code, test_cases=None):
        """Execute code safely and return results."""
        try:
            # Learner code below can reach os.environ despite the
            # restrictions; the inputs must already be out of it.
            _pop_sensitive_env()

            # Set up security
            self.setup_security()

            # Validate code
            self.validate_code(code)

            # The learner phase runs in a child process: this process holds
            # test_cases (with expected outputs) and must never execute
            # learner code itself, or frame-walking reaches them.
            start_time = time.time()
            run = self._run_learner_child(code)
            execution_time = time.time() - start_time

            if run.get("error_type") == "timeout":
                raise CodeExecutionError(run.get("error") or "Code execution timed out")
            if run.get("error_type") == "memory":
                raise MemoryError()
            if run.get("error_type") == "security":
                raise SecurityError(run.get("error") or "Security Error")

            # Run test cases if provided
            test_results = []
            if test_cases:
                test_results = self.run_test_cases(code, test_cases)

            # Any error_type left here means the learner's code raised or its
            # process died. Nothing else may pass through: "system" would
            # read as an outage.
            failed = bool(run.get("error_type"))
            result = {
                "success": not failed,
                # Capped again here: code that writes to the real fd can put
                # its own, larger result line in front of this process.
                "stdout": cap_output(str(run.get("stdout", ""))),
                "stderr": cap_output(str(run.get("stderr", ""))),
                "execution_time": execution_time,
                "test_results": test_results,
                "memory_used": resource.getrusage(resource.RUSAGE_CHILDREN).ru_maxrss,
            }
            if failed:
                result["error_type"] = "execution"
                # Set when the process died. An exception has no "error": its
                # traceback is in stderr, and the editors show "error" in
                # place of the output.
                if run.get("error"):
                    result["error"] = cap_output(str(run["error"]))
            return result

        except SecurityError as e:
            return {
                "success": False,
                "error": f"Security Error: {str(e)}",
                "error_type": "security",
            }
        except CodeExecutionError as e:
            return {"success": False, "error": str(e), "error_type": "timeout"}
        except MemoryError:
            return {"success": False, "error": "Memory limit exceeded", "error_type": "memory"}
        except Exception as e:
            return {
                "success": False,
                "error": f"Execution Error: {str(e)}",
                "error_type": "execution",
                "traceback": traceback.format_exc(),
            }
        finally:
            # Ensure timeout is cancelled
            signal.alarm(0)

    def _child_env(self, mode):
        """A child environment with no CODE/TEST_CASES in it."""
        env = {k: v for k, v in os.environ.items() if k not in SENSITIVE_ENV_VARS}
        env[CHILD_ENV] = mode
        env["TIME_LIMIT"] = str(max(1, int(self.time_limit)))
        env["MEMORY_LIMIT"] = str(self.memory_limit)
        return env

    def _spawn_child(self, mode, payload):
        """Run this script in a child mode; return (returncode, out, err).

        A subprocess timeout expiry comes back as returncode None.
        Children inherit this process's resource limits (setup_security
        ran in the supervisor before any spawn).
        """
        try:
            proc = subprocess.run(  # nosec B603  # fixed argv, no shell
                [sys.executable, os.path.abspath(__file__)],
                input=json.dumps(payload),
                capture_output=True,
                text=True,
                timeout=float(self.time_limit) + 5,
                env=self._child_env(mode),
            )
        except subprocess.TimeoutExpired:
            return None, "", "Code execution timed out"
        return proc.returncode, proc.stdout, proc.stderr

    def _run_learner_child(self, code):
        """Run the learner phase in a child; return its JSON result.

        The child writes one JSON line; anything else on its stdout is
        the learner writing to the real fd, which only corrupts their
        own reported output, so taking the last JSON line is safe here
        (unlike test grading, which trusts no child-authored verdict).
        """
        returncode, out, err = self._spawn_child("run", {"code": code})
        if returncode is None:
            return {"error_type": "timeout", "error": err}
        for line in reversed(out.splitlines()):
            line = line.strip()
            if not line:
                continue
            try:
                result = json.loads(line)
            except ValueError:
                continue
            if isinstance(result, dict) and "stdout" in result:
                return result
        if returncode in (-signal.SIGKILL, -signal.SIGXCPU):
            # The kernel's kill for too much memory and for too much CPU
            # time look the same from here.
            message = "Time or memory limit exceeded"
            return {"error_type": "execution", "error": message, "stdout": "", "stderr": ""}
        return {
            "error_type": "execution",
            "error": (err or "").strip()[-500:] or "Learner process failed",
            "stdout": "",
            "stderr": (err or "").strip()[-500:],
        }

    def run_test_cases(self, code, test_cases):
        """Grade test cases, comparing here in the supervisor.

        Each test runs in a child that receives only {code, test_code}
        on stdin — never `expected_output` — and returns the test
        code's raw captured stdout on its stdout pipe (exit 0), or an
        error on stderr (exit 3). There is no child-authored verdict
        to forge: the comparison below is the only grading.
        """
        test_results = []

        for i, test_case in enumerate(test_cases):
            test_name = f"Test {i + 1}"
            try:
                if not isinstance(test_case, dict):
                    raise CodeExecutionError("Test case is not an object")
                test_name = test_case.get("name", test_name)

                returncode, out, err = self._spawn_child(
                    "test", {"code": code, "test_code": test_case.get("test_code", "")}
                )
                if returncode is None:
                    raise CodeExecutionError(err)
                if returncode != 0:
                    raise CodeExecutionError(
                        (err or "").strip()[-500:] or f"Test process failed (exit {returncode})"
                    )

                actual_output = out.strip()
                expected_output = str(test_case.get("expected_output", "")).strip()
                test_results.append(
                    {
                        "test_number": i + 1,
                        "passed": actual_output == expected_output,
                        "expected_output": expected_output,
                        "actual_output": cap_output(actual_output),
                        "test_name": test_name,
                    }
                )

            except Exception as e:
                test_results.append(
                    {
                        "test_number": i + 1,
                        "passed": False,
                        "error": str(e),
                        "test_name": test_name,
                    }
                )

        return test_results


def _silence_fd1():
    """Point fd 1 at /dev/null during the learner phase of a test child.

    Python-level redirection already discards the learner's prints;
    this also discards direct os.write(1, ...) before the test phase,
    whose captured text is what the supervisor grades. Returns the
    saved fd to restore, or None where unsupported. (A learner who
    hunts /proc/self/fd for the saved fd can still reach the pipe —
    but they can only pollute their own graded output, since the
    expected value never enters this process.)
    """
    try:
        saved = os.dup(1)
        devnull = os.open(os.devnull, os.O_WRONLY)
        os.dup2(devnull, 1)
        os.close(devnull)
        return saved
    except OSError:
        return None


def _restore_fd1(saved):
    if saved is None:
        return
    try:
        sys.stdout.flush()
    except Exception:  # nosec B110  # fd restore must proceed regardless
        pass
    os.dup2(saved, 1)
    os.close(saved)


def run_child(mode):
    """Child modes: run the learner phase, or one test case.

    "run": payload {"code"}; writes one JSON result line
    {stdout, stderr, error_type?} to stdout.
    "test": payload {"code", "test_code"}; writes ONLY the test
    code's raw captured stdout (exit 0), or an error to stderr
    (exit 3). The supervisor does the comparing.

    Payloads arrive on stdin and are consumed before anything
    executes. This process must never hold expected outputs.
    Resource limits are inherited from the supervisor.
    """
    _pop_sensitive_env()
    os.environ.pop(CHILD_ENV, None)
    try:
        payload = json.loads(sys.stdin.read() or "{}")
        if not isinstance(payload, dict):
            raise CodeExecutionError("Bad child payload")
        code = payload.get("code", "")
        time_limit = int(os.environ.get("TIME_LIMIT", "30"))
        memory_limit = int(os.environ.get("MEMORY_LIMIT", str(128 * 1024 * 1024)))
        executor = CodeExecutor(time_limit=time_limit, memory_limit=memory_limit)
        executor.validate_code(code)

        signal.signal(signal.SIGALRM, executor.timeout_handler)
        signal.alarm(max(1, time_limit))
        try:
            if mode == "run":
                out_capture = CappedOutput()
                err_capture = CappedOutput()
                env = executor.create_safe_environment()
                result = {"stdout": "", "stderr": ""}
                with redirect_stdout(out_capture), redirect_stderr(err_capture):
                    try:
                        exec(code, env)  # nosec B102  # the learner's code
                    except (CodeExecutionError, MemoryError) as limit_error:
                        result["error_type"] = (
                            "memory" if isinstance(limit_error, MemoryError) else "timeout"
                        )
                        result["error"] = str(limit_error) or "Memory limit exceeded"
                    except (Exception, SystemExit, KeyboardInterrupt) as e:
                        result["error_type"] = "execution"
                        err_capture.write(f"Error: {str(e)}\n")
                        err_capture.write(traceback.format_exc())
                result["stdout"] = out_capture.getvalue()
                result["stderr"] = err_capture.getvalue()
                sys.stdout.write(json.dumps(result) + "\n")
                sys.stdout.flush()
                return

            # mode == "test": learner phase with fd 1 silenced, then the
            # author's test code; only its captured output is written out.
            saved_fd = _silence_fd1()
            try:
                env = executor.create_safe_environment()
                with redirect_stdout(StringIO()), redirect_stderr(StringIO()):
                    exec(code, env)  # nosec B102  # the learner's code again, for the tests
            finally:
                _restore_fd1(saved_fd)
            captured = StringIO()
            with redirect_stdout(captured), redirect_stderr(StringIO()):
                exec(payload.get("test_code", ""), env)  # nosec B102  # author's test code
            sys.stdout.write(captured.getvalue())
            sys.stdout.flush()
        finally:
            signal.alarm(0)
    except (Exception, SystemExit, KeyboardInterrupt) as e:
        if mode == "run":
            error_type = (
                "security"
                if isinstance(e, SecurityError)
                else "timeout" if isinstance(e, CodeExecutionError) else "execution"
            )
            sys.stdout.write(
                json.dumps({"stdout": "", "stderr": "", "error_type": error_type, "error": str(e)})
                + "\n"
            )
            sys.stdout.flush()
            return
        sys.stderr.write((str(e) or type(e).__name__) + "\n")
        sys.stderr.flush()
        raise SystemExit(3)


def _reexec_with_clean_env(payload):
    """Re-exec this script with CODE/TEST_CASES out of the environment.

    The payload travels on an anonymous memfd, so the new process
    image's environment block (readable at /proc/self/environ even
    after unsetenv) never contained the inputs. Linux only; returns
    False where unavailable (the caller then continues in-process,
    which is the pre-existing behaviour off-Linux, e.g. local tests).
    """
    if (
        sys.platform != "linux"
        or __name__ != "__main__"
        or os.environ.get("LS_REEXECED") == "1"
        or not hasattr(os, "memfd_create")
    ):
        return False
    try:
        fd = os.memfd_create("ls-input", 0)
        try:
            os.write(fd, json.dumps(payload).encode("utf-8"))
            os.lseek(fd, 0, os.SEEK_SET)
            os.set_inheritable(fd, True)
            env = {k: v for k, v in os.environ.items() if k not in SENSITIVE_ENV_VARS}
            env["LS_REEXECED"] = "1"
            env["LS_INPUT_FD"] = str(fd)
            os.execve(  # nosec B606  # fixed argv: this script itself, no shell
                sys.executable, [sys.executable, os.path.abspath(__file__)], env
            )
        except BaseException:
            os.close(fd)
            raise
    except OSError:
        return False
    return True  # unreachable: execve does not return on success


def _read_reexec_payload():
    """Read the payload a pre-re-exec parent left on a memfd, or None."""
    raw_fd = os.environ.pop("LS_INPUT_FD", None)
    if raw_fd is None:
        return None
    try:
        fd = int(raw_fd)
        chunks = []
        while True:
            chunk = os.read(fd, 65536)
            if not chunk:
                break
            chunks.append(chunk)
        os.close(fd)
        return json.loads(b"".join(chunks).decode("utf-8"))
    except (OSError, ValueError):
        return None


def main():
    """Main execution function."""
    child_mode = os.environ.get(CHILD_ENV)
    if child_mode in ("run", "test"):
        run_child(child_mode)
        return

    try:
        payload = _read_reexec_payload()
        if payload is not None:
            code = payload.get("code", "")
            test_cases = payload.get("test_cases") or []
            time_limit = int(payload.get("time_limit", 30))
            memory_limit = int(payload.get("memory_limit", 128 * 1024 * 1024))
        else:
            # Read the inputs, then remove them from the environment
            # before any learner code executes.
            code = os.environ.pop("CODE", "")
            test_cases_json = os.environ.pop("TEST_CASES", "[]")
            time_limit = int(os.environ.get("TIME_LIMIT", "30"))
            memory_limit = int(os.environ.get("MEMORY_LIMIT", str(128 * 1024 * 1024)))

            # If no code from environment, read from stdin
            if not code:
                code = sys.stdin.read()

            # Parse test cases
            test_cases = json.loads(test_cases_json) if test_cases_json else []

            # On Linux, continue in a fresh process image whose
            # environment never held the inputs (/proc/self/environ).
            _reexec_with_clean_env(
                {
                    "code": code,
                    "test_cases": test_cases,
                    "time_limit": time_limit,
                    "memory_limit": memory_limit,
                }
            )

        # Create executor and run code
        executor = CodeExecutor(time_limit=time_limit, memory_limit=memory_limit)
        result = executor.execute_code(code, test_cases)

        # Output result as JSON
        print(json.dumps(result, indent=2))

    except Exception as e:
        error_result = {
            "success": False,
            "error": f"System Error: {str(e)}",
            "error_type": "system",
            "traceback": traceback.format_exc(),
        }
        print(json.dumps(error_result, indent=2))
        sys.exit(1)


if __name__ == "__main__":
    main()
