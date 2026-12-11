/* Practice helper for exercise P02 (streams). Prints 300 report lines on standard output and one notice on
 * standard error, then exits with status 3. The notice text is read from a file that only the service account
 * can read, so the program has to be run to see it. It takes no arguments and uses no environment variable. */
#include <stdio.h>
#include <string.h>

#ifndef MSG_PATH
#define MSG_PATH "/var/lib/ladder-practice/p02.msg"
#endif

int main(void) {
    char msg[128] = "";
    FILE *f = fopen(MSG_PATH, "r");
    if (f) {
        if (fgets(msg, sizeof msg, f)) msg[strcspn(msg, "\r\n")] = 0;
        fclose(f);
    }
    for (int i = 1; i <= 300; i++) {
        printf("report: record %03d checked\n", i);
        if (i == 137) {
            fflush(stdout);
            fprintf(stderr, "notice: %s\n", msg);
        }
    }
    return 3;
}
