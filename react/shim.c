/* One JavaScript engine per process, which runs the bundle that `vein build` made. */
#include <stdint.h>
#include <stddef.h>
#ifdef VEIN_NO_ENGINE
/* For `vein dev`, which has the browser draw components. */
int64_t vein_js_open(const uint8_t *code, size_t len, uint8_t *out, size_t room) { (void)code; (void)len; (void)out; (void)room; return -1; }
int64_t vein_js_render(const uint8_t *ask, size_t len, uint64_t ms, uint8_t *out, size_t room) { (void)ask; (void)len; (void)ms; (void)out; (void)room; return -1; }
#else
#include <stdlib.h>
#include <string.h>
#include <time.h>
#include "quickjs.h"

static JSRuntime *rt;
static JSContext *ctx;
static int64_t deadline;

static int64_t now_ms(void) {
  struct timespec t;
  clock_gettime(CLOCK_MONOTONIC, &t);
  return (int64_t)t.tv_sec * 1000 + t.tv_nsec / 1000000;
}

static int too_long(JSContext *c, void *unused) { (void)c; (void)unused; return now_ms() > deadline; }

static void jobs(void) {
  JSContext *c;
  while (JS_ExecutePendingJob(rt, &c) > 0) {}
}

/* What went wrong, or a value as text. Returns its length, negative for a mistake. */
static int64_t give(JSValue v, uint8_t *out, size_t room) {
  int bad = JS_IsException(v);
  if (bad) v = JS_GetException(ctx);
  size_t n = 0;
  const char *s = JS_ToCStringLen(ctx, &n, v);
  if (!s) { JS_FreeValue(ctx, JS_GetException(ctx)); JS_FreeValue(ctx, v); return bad ? -1 : 0; }
  if (n <= room) memcpy(out, s, n);
  JS_FreeCString(ctx, s);
  JS_FreeValue(ctx, v);
  return bad ? -(int64_t)(n < room ? n : room) - 1 : (int64_t)n;
}

void vein_js_close(void) {
  if (!rt) return;
  JS_FreeContext(ctx);
  JS_FreeRuntime(rt);
  rt = NULL;
}

/* Starts over with `code`. 0, or as `give` for a mistake. */
int64_t vein_js_open(const uint8_t *code, size_t len, uint8_t *out, size_t room) {
  vein_js_close();
  rt = JS_NewRuntime();
  if (!rt) return -1;
  JS_SetMemoryLimit(rt, 256u << 20);
  JS_SetMaxStackSize(rt, 1u << 20);
  JS_SetInterruptHandler(rt, too_long, NULL);
  ctx = JS_NewContext(rt);
  if (!ctx) { JS_FreeRuntime(rt); rt = NULL; return -1; }
  /* The parser wants a zero after the text. */
  char *text = malloc(len + 1);
  if (!text) { vein_js_close(); return -1; }
  memcpy(text, code, len);
  text[len] = 0;
  deadline = now_ms() + 5000;
  JSValue v = JS_Eval(ctx, text, len, "components.js", JS_EVAL_TYPE_GLOBAL);
  free(text);
  if (JS_IsException(v)) { int64_t n = give(v, out, room); vein_js_close(); return n; }
  JS_FreeValue(ctx, v);
  jobs();
  return 0;
}

/* veinRender(ask): `ask` is JSON, and so is the answer. Longer than `room`: call again. */
int64_t vein_js_render(const uint8_t *ask, size_t len, uint64_t ms, uint8_t *out, size_t room) {
  if (!rt) return -1;
  JS_UpdateStackTop(rt);
  deadline = now_ms() + (int64_t)ms;
  JSValue g = JS_GetGlobalObject(ctx), f = JS_GetPropertyStr(ctx, g, "veinRender"), a = JS_NewStringLen(ctx, (const char *)ask, len);
  JSValue started = JS_Call(ctx, f, g, 1, (JSValueConst *)&a);
  JS_FreeValue(ctx, a);
  JS_FreeValue(ctx, f);
  int64_t n;
  if (JS_IsException(started)) n = give(started, out, room);
  else {
    JS_FreeValue(ctx, started);
    jobs();
    n = give(JS_GetPropertyStr(ctx, g, "veinAnswer"), out, room);
  }
  JS_FreeValue(ctx, g);
  return n;
}
#endif
