# Models & migrations

Describe a table as a struct. The compiler then checks your queries, and `vein db generate` writes the SQL that changes the database.

`db` is a package of its own, on top of Blood's `sql`. You can use both side by side.

## Add the package

```blood web/package.blood
Dep { name: "db", source: .Git { url: "https://github.com/tsiresymila1/vein.git", tag: "v0.13.0", path: "db" }, caps: [.Clock, .Env, .Fs, .Stdio] }
Dep { name: "sql", source: .Blood, caps: [.Clock] }
Dep { name: "sql.sqlite", source: .Blood, caps: [.Clock, .Fs, .Stdio] }
```

`sql.sqlite` needs [a line in `workspace.blood`](/data#add-the-packages) as well. Then run `blood pkg lock`.

## Describe a table

```blood web/models.blood
namespace web

@derive(sql.Table, db.Model)
@sql.Table(name: "authors")
pub struct Author {
    pub id: i64 = 0
    pub name: str
    @sql.Table(unique: true) pub email: str
}

@derive(sql.Table, db.Model)
@sql.Table(name: "posts")
pub struct Post {
    pub id: i64 = 0
    pub title: str
    pub likes: i64 = 0
    pub draft: bool = true
    @db.Model(references: "authors.id", on_delete: "cascade", index: true) pub author: Option<i64> = .None
}
```

The database picks the `id` of a new row, so it is 0 until then. An `Option` may be empty.

| On a field | |
|---|---|
| `@sql.Table(unique: true)` | no two rows have the same value |
| `@sql.Table(default_expr: "0")` | what rows get that exist already, when the column is new |
| `@sql.Table(column: "added_by")` | another name in the database |
| `@db.Model(references: "authors.id")` | the row it points at has to exist |
| `@db.Model(.., on_delete: "cascade")` | goes with that row; or `"set null"`, `"restrict"` |
| `@db.Model(index: true)` | makes filters on this column fast |

Both kinds can stand on one field.

## Write the migration

```sh
vein db generate start
```

This compares the structs with the last migration and writes a folder:

```text
migrations/0001_start/sqlite.sql
migrations/0001_start/postgres.sql
migrations/0001_start/tables.json
```

Read the SQL, change it if you like, and commit all three. The app runs what is new when it starts:

```blood web/main.blood
namespace web

pub fn main() fails { std.sys.IoError, http.RouteConflict, sql.Error } {
    provide { std.sys.Host, sql.sqlite.Open("app.db", sql.sqlite.OpenOptions {}) } {
        let _ = sql.migrate(gen.migrations())?
        provide { gen.App, vein.Runtime } { vein.serve()? }
    }
}
```

The SQL is part of the program, so a server needs no extra files. Never edit a migration that has run somewhere: change the struct and generate the next one.

`vein db generate` doesn't guess where your data is at stake:

```sh
vein db generate title --rename posts.name=title   # the same column with a new name
vein db generate title --rename notes=posts        # the same table
vein db generate title --drop                      # columns and tables that are gone, with their data
```

A new column needs an `Option` or a `default_expr`, because rows that exist need a value. For SQL of your own, add a folder with the next number and a `sqlite.sql`, a `postgres.sql` or both.

If your app has the package `auth`, its tables are included. In an app that makes them with `auth.schema()`, they are left alone.

## Query

`Post.c()` has the columns. Each knows its type: comparing `p.likes` with a text doesn't compile.

```blood web/posts.blood
namespace web

pub fn popular(word: Option<str>) -> Vec<Post> needs { sql.Db } fails { sql.Error } {
    let p = Post.c()
    db.table<Post>()
        .filter(db.eq(p.draft, false))
        .filter(db.any_of([db.gt(p.likes, 100), db.eq(p.author, .Some(1))]))
        .filter_some(word, { w => db.contains(p.title, w) })
        .sort(db.desc(p.likes))
        .limit(20)
        .all()?
}
```

Nothing happens until the last call:

| | |
|---|---|
| `.all()?` | the rows |
| `.first()?` | the first one, or `None` |
| `.one()?` | the first one; fails with `sql.Error.NotFound` without any |
| `.count()?`, `.exists()?` | a number, a `bool` |
| `.values(p.title)?` | one column |
| `.page(number, 20)?` | `rows`, `pages` and `total`, for page links |

The conditions are `eq`, `ne`, `lt`, `le`, `gt`, `ge`, `among`, `contains`, `empty` and `filled`, and `all_of`, `any_of` and `not` combine them. `db.eq(p.author, .None)` finds rows without an author.

`Post.find(id)?` gets one row by its id.

## Add, change and remove

```blood web/changes.blood
namespace web

pub fn changes() needs { sql.Db } fails { sql.Error } {
    let p = Post.c()
    let a = Author.c()

    let new = db.insert(Post { title: "Hello" })?
    let _ = db.insert_all([Post { title: "One" }, Post { title: "Two" }])?
    let _ = db.save(Post { title: "Hello again", ..new })?
    let _ = db.upsert(Author { name: "Ada", email: "ada@example.com" }, a.email)?

    let _ = db.table<Post>().filter(db.eq(p.id, 1)).update([db.set(p.draft, false), db.add(p.likes, 1)])?
    let _ = db.table<Post>().filter(db.lt(p.likes, 1)).delete()?
}
```

- `insert` gives the row back with its id. `insert_all` adds all rows or none.
- `save` writes every column. When two people may change a row at once, `update` only what changed.
- `db.add` counts in the database, so no like gets lost.
- `upsert` writes over the row with the same value in a unique column.
- `update` and `delete` without a filter fail. `.everywhere()` says that you mean the whole table.

## Two tables at once

```blood web/joins.blood
namespace web

pub fn with_authors() -> Vec<(Post, Option<Author>)> needs { sql.Db } fails { sql.Error } {
    let p = Post.c()
    let a = Author.c()
    db.join<Post, Author>(db.on_some(p.author, a.id)).sort(db.asc(p.id)).maybe()?
}
```

`.maybe()` keeps posts without an author; `.all()` leaves them out. Write `db.on` when the first column can't be empty. For more than two tables, sums and groups, write [`sql"..."`](/data): `${Post.table()}` and `${p.title}` fit into it.

## Limits

- A changed key, and tables that point at each other, have to be written by hand.
- Two branches can both have a migration `0004`. `vein` stops and says so: delete yours, and generate it again after the merge.
- Several changes that belong together go into [`sql.tx_write`](https://github.com/anomalyco/blood).
