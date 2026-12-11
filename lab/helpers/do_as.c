/* ShellLadder training helper. It is installed setuid ON PURPOSE in a few levels.
 * It runs a command and leaves the effective user id exactly as this file's owner. */
#include <errno.h>
#include <stdio.h>
#include <string.h>
#include <unistd.h>

int main(int argc, char **argv) {
    if (argc < 2) {
        fprintf(stderr, "Run a command with this program's effective user.\n  Example: %s id\n", argv[0]);
        return 2;
    }
    execvp(argv[1], argv + 1);
    fprintf(stderr, "%s: cannot run '%s': %s\n", argv[0], argv[1], strerror(errno));
    return 127;
}
