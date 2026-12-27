// SPDX-License-Identifier: Apache-2.0
// SPDX-FileCopyrightText: 2026 SubLang International <https://sublang.ai>

/* An outside program that puts a person's folder where Spex's stood.
 * racer second <folder> <mine> <aside>  once the mark file is a second, new file, move folder aside and mine in */
#include <stdio.h>
#include <string.h>
#include <errno.h>
#include <unistd.h>
#include <sys/stat.h>
#include <time.h>
int main(int n, char **a) {
  time_t end = time(0) + 60;
  char mark[4096]; snprintf(mark, sizeof mark, "%s/spex-verify.txt", a[2]);
  struct stat s; ino_t first = 0;
  for (;;) {
    if (stat(mark, &s) == 0 && s.st_size > 0) {
      if (!first) first = s.st_ino;
      else if (s.st_ino != first) break;
    }
    if (time(0) > end) { puts("racer: never"); return 1; }
  }
  int one = rename(a[2], a[4]), two = rename(a[3], a[2]);
  printf("racer: moved aside %d, put in place %d\n", one, two);
  return one || two;
}
