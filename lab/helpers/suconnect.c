/* ShellLadder training helper (level 20). Installed setuid ON PURPOSE.
 * Connects to 127.0.0.1:PORT, reads one line, and if that line equals the current level's password
 * sends back the next level's password. The current password is read with the REAL uid (the learner),
 * the next one with the EFFECTIVE uid (the owner of this file). */
#include <arpa/inet.h>
#include <errno.h>
#include <netinet/in.h>
#include <stdio.h>
#include <stdlib.h>
#include <string.h>
#include <sys/socket.h>
#include <sys/time.h>
#include <unistd.h>

#ifndef CUR_PASS
#error "define CUR_PASS"
#endif
#ifndef NEXT_PASS
#error "define NEXT_PASS"
#endif

static int read_secret(const char *path, char *buf, size_t n) {
    FILE *f = fopen(path, "r");
    if (!f) return -1;
    if (!fgets(buf, (int)n, f)) { fclose(f); return -1; }
    fclose(f);
    buf[strcspn(buf, "\r\n")] = 0;
    return 0;
}

int main(int argc, char **argv) {
    if (argc != 2) {
        fprintf(stderr, "Usage: %s <port>\nConnects to a service on this machine, reads one line from it, and if the line\n"
                        "is the password of this level, sends back the password of the next level.\n", argv[0]);
        return 2;
    }
    char *end = NULL;
    long port = strtol(argv[1], &end, 10);
    if (*argv[1] == 0 || *end != 0 || port < 1024 || port > 65535) {
        fprintf(stderr, "The port must be a number from 1024 to 65535.\n");
        return 2;
    }
    uid_t ruid = getuid(), euid = geteuid();
    char cur[128], next[128];
    if (seteuid(ruid) != 0) { perror("seteuid"); return 1; }
    int rc = read_secret(CUR_PASS, cur, sizeof cur);
    if (seteuid(euid) != 0) { perror("seteuid"); return 1; }
    if (rc != 0 || read_secret(NEXT_PASS, next, sizeof next) != 0) {
        fprintf(stderr, "Internal error: cannot read the stored passwords.\n");
        return 1;
    }
    int s = socket(AF_INET, SOCK_STREAM, 0);
    if (s < 0) { perror("socket"); return 1; }
    struct timeval tv = { 10, 0 };
    setsockopt(s, SOL_SOCKET, SO_RCVTIMEO, &tv, sizeof tv);
    struct sockaddr_in a;
    memset(&a, 0, sizeof a);
    a.sin_family = AF_INET;
    a.sin_port = htons((unsigned short)port);
    inet_pton(AF_INET, "127.0.0.1", &a.sin_addr);
    if (connect(s, (struct sockaddr *)&a, sizeof a) != 0) {
        fprintf(stderr, "Could not connect to 127.0.0.1:%ld: %s\n", port, strerror(errno));
        return 1;
    }
    char line[256];
    size_t len = 0;
    while (len < sizeof line - 1) {
        char c;
        ssize_t r = recv(s, &c, 1, 0);
        if (r <= 0) break;
        if (c == '\n') break;
        line[len++] = c;
    }
    line[len] = 0;
    if (len && line[len - 1] == '\r') line[--len] = 0;
    printf("Read: %s\n", line);
    if (strcmp(line, cur) == 0) {
        printf("Password matches, sending the next password.\n");
        char out[160];
        int n = snprintf(out, sizeof out, "%s\n", next);
        if (send(s, out, (size_t)n, 0) < 0) perror("send");
    } else {
        printf("That is not the password of this level. Nothing was sent.\n");
    }
    close(s);
    return 0;
}
