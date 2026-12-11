/* Prints real/effective uid and gid. Used by the lab self-test to prove that setuid
 * execution works in the container runtime. Reveals nothing secret. */
#include <stdio.h>
#include <unistd.h>
int main(void) {
    printf("%u %u %u %u\n", (unsigned)getuid(), (unsigned)geteuid(),
           (unsigned)getgid(), (unsigned)getegid());
    return 0;
}
