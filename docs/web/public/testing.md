# Testing

Send requests to the whole app without a server or a browser.

## Test a page

```blood web_tests.blood
namespace web

test "the home page greets visitors" {
    provide { std.sys.Host, web.Todos.Memory, gen.App, vein.Runtime } {
        let home = http.call_exchange(http.TestReq.get("/"))
        assert home.status == 200
        assert home.body_text()?.contains("<h1>Hello")
    }
}
```

Run `vein test`. It skips tests whose code hasn't changed.

## Test an action

An action refuses requests from other sites, so say where yours comes from:

```blood
let post = http.TestReq.post("/_vein/action/app.todos.add")
    .host("x.dev")
    .header("Origin", "http://x.dev")
    .body_text("text=milk")
assert http.call_exchange(post).status == 303
assert http.call_exchange(http.TestReq.get("/todos")).body_text()?.contains("milk")
```

## Replace a service

Provide another layer in the test. No mocking library is needed:

```blood
layer Todos.Two: Todos {
    fn all() -> Vec<Todo> { [Todo { id: 1, text: "a", done: false }, Todo { id: 2, text: "b", done: true }] }
    fn add(_text: str) {}
    fn toggle(_id: u64) {}
}
```

## Pages with loading.bloodx

They stream, and `http.call_exchange` doesn't wait for the second part. Test the function itself, or use a browser. `after` functions don't run in tests either: call them yourself.
