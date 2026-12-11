/* ShellLadder training helper (level 32): a login shell that upper-cases every line before running it.
 * Installed setuid ON PURPOSE. It makes the real uid equal to the effective uid, then hands each line to sh -c. */
#include <ctype.h>
#include <stdio.h>
#include <stdlib.h>
#include <unistd.h>

int main(void) {
    uid_t e = geteuid();
    if (setreuid(e, e) != 0) { perror("setreuid"); return 1; }
    char line[1024];
    puts("WELCOME TO THE UPPERCASE SHELL");
    for (;;) {
        fputs(">> ", stdout);
        fflush(stdout);
        if (!fgets(line, sizeof line, stdin)) { putchar('\n'); break; }
        for (char *p = line; *p; p++) *p = (char)toupper((unsigned char)*p);
        system(line);
    }
    return 0;
}
