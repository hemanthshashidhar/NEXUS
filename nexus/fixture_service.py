"""Private Lab worker. Fixed protocol, working directory and resource limits."""
import resource
import sys
from pathlib import Path


def main():
    resource.setrlimit(resource.RLIMIT_CPU,(1,1))
    resource.setrlimit(resource.RLIMIT_AS,(64<<20,64<<20))
    resource.setrlimit(resource.RLIMIT_FSIZE,(4096,4096))
    if Path("mode").read_bytes() != b"ready\n":
        return 21
    if not Path("dependency").is_file():
        return 22
    for line in sys.stdin.buffer:
        if line == b"PING\n":
            print("PONG",flush=True)
        elif line == b"STOP\n":
            return 0
        else:
            return 23
    return 0


if __name__=="__main__":
    sys.exit(main())
