# Models & migrations

Describe a table as a struct. The compiler then checks your queries, and `vein db generate` writes the SQL that changes the database.

`db` is a package of its own, on top of Blood's `sql`. You can use both side by side.

## Add the package

In your app's folder:

```sh
vein add db
```

This adds the packages, opens SQLite or Postgres in `main.blood`, writes an example in `web/models.blood` and its first migration. `vein add studio` adds [pages to look at your data](#look-at-the-data).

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

@derive(std.Name, std.FromName, std.Json, db.Choice)
pub enum State { Draft, Shown, Hidden }

@derive(sql.Table, db.Model, std.Json)
@sql.Table(name: "posts")
pub struct Post {
    pub id: i64 = 0
    pub title: str
    @db.Model(check: "{} >= 0") pub likes: i64 = 0
    pub draft: bool = true
    pub state: State = .Draft
    @db.Model(references: "authors.id", on_delete: "cascade", index: true) pub author: Option<i64> = .None
}

@derive(sql.Table, db.Model)
@sql.Table(name: "tags")
pub struct Tag {
    pub id: i64 = 0
    @sql.Table(unique: true) pub name: str
}

/// Which post has which tag.
@derive(sql.Table, db.Model)
@sql.Table(name: "taggings")
@db.Model(uniques: "post, tag")
pub struct Tagging {
    pub id: i64 = 0
    @db.Model(references: "posts.id", on_delete: "cascade") pub post: i64
    @db.Model(references: "tags.id", on_delete: "cascade", index: true) pub tag: i64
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
| `@db.Model(check: "{} >= 0")` | what has to hold; `{}` is the column |

| On the struct | |
|---|---|
| `@db.Model(uniques: "post, tag")` | no two rows have the same pair. Write more with `;` between |
| `@db.Model(key: "hall, seat")` | the key is several columns together. Mark one of them with `@sql.Table(pk: true)` as well |
| `@db.Model(indexes: "state, likes")` | makes filters on both fast |

Both kinds can stand on one field.

**Fields of other types.** An enum without fields becomes a text column with `@derive(std.Name, std.FromName, db.Choice)`: `State.Draft` is kept as `draft`. A struct or a list goes into one column as `db.Json<Size>`: write `db.Json { value: size }` and read `row.size.value`. You can't filter by what is in it.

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

Read the SQL, change it if you like, and commit all three. The app runs what is new when it starts, by `sql.migrate(gen.migrations())?` in `main.blood`.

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

Each model has `rows()`. Name a row in the block, and every column has its type: comparing `p.likes` with a text doesn't compile.

```blood web/posts.blood
namespace web

pub fn popular(word: Option<str>) -> Vec<Post> needs { sql.Db } fails { sql.Error } {
    Post.rows()
        .filter { p => p.draft.eq(false).and(p.likes.gt(100).or(p.author.eq(.Some(1)))) }
        .filter_some(word) { p, w => p.title.contains(w) }
        .sort { p => p.likes.desc() }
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
| `.pick { p => p.title.get() }?` | one column |
| `.page(number, 20)?` | `rows`, `pages` and `total`, for page links |

| Conditions | |
|---|---|
| `eq`, `ne`, `lt`, `le`, `gt`, `ge` | compare with a value |
| `between(1, 10)` | from, to, with both |
| `among([1, 2])`, `outside(..)` | one of these, none of these |
| `contains`, `starts`, `ends` | a part of a text, in any case |
| `empty()`, `filled()` | whether there is a value; `eq(.None)` asks the same |
| `a.and(b)`, `a.or(b)`, `a.not()` | combine them |
| `db.raw(sql"${p.likes.col()} % 2 = 0")` | anything else |

`.sort`, `.limit(n)`, `.skip(n)` and `.distinct()` shape the answer. `p.author.asc_filled()` puts empty values at the end, in both databases.

`Post.find(id)?` gets one row by its id.

> A block can't stand in the head of an `if`. Give the answer a name first: `let n = Post.rows().filter { .. }.count()?`, then `if n == 0`.

## Long lists

`.page` counts all rows each time, and shows one twice when another is added meanwhile. For lists that grow, `.slice` goes on where the last piece ended:

```blood web/lists.blood
namespace web

/// The most liked first, twenty at a time. `after` is the `next` of the piece before.
pub fn liked(after: Option<str>) -> db.Slice<Post> needs { sql.Db } fails { sql.Error } {
    Post.rows().sort { p => p.likes.desc() }.slice(after, 20)?
}

/// Every post, 500 in memory at a time.
pub fn titles() -> str needs { sql.Db } fails { sql.Error } {
    let out = ""
    Post.rows().each(500) { some => for p in some { out.push("${p.title}\n") } }?
    out
}
```

`some.rows` has the posts, and `some.next` goes into the link to the next ones: `<vein.Link href={"/?after=$next"}>`. It is `None` at the end. Anyone can change an address, so a `next` that isn't one fails with `sql.Error.Decode`: answer that with a 404. Sort by columns that are never empty.

## Add, change and remove

```blood web/changes.blood
namespace web

pub fn changes() needs { sql.Db } fails { sql.Error } {
    let new = Post.add(Post { title: "Hello" })?
    let _ = Post.add_all([Post { title: "One" }, Post { title: "Two" }])?
    let _ = Post { title: "Hello again", ..new }.save()?

    let _ = Post.rows().filter { p => p.id.eq(1) }.update { p => [p.draft.to(false), p.likes.plus(1)] }?
    let _ = Post.rows().filter { p => p.likes.lt(1) }.delete()?

    // By a unique column: writes over the row that is there, or leaves it alone.
    let _ = db.upsert(Author { name: "Ada", email: "ada@example.com" }, Author.f().email.col())?
    let _ = db.insert_new(Tag { name: "news" })?
}
```

- `add` gives the row back with its id. `add_all` adds all rows or none.
- `save` writes every column. When two people may change a row at once, `update` only what changed.
- `plus` counts in the database, so no like gets lost. A negative number takes away.
- `update` and `delete` without a filter fail. `.everywhere()` says that you mean the whole table. `update_back` and `delete_back` also give you the rows.

## Rows that belong together

`references` on the models is all that relations need.

```blood web/relations.blood
namespace web

/// Each author with their three most liked posts.
pub fn front() -> Vec<(Author, Vec<Post>)> needs { sql.Db } fails { sql.Error } {
    let best = Post.rows().filter { p => p.draft.eq(false) }.sort { p => p.likes.desc() }.limit(3)
    Author.rows().sort { a => a.name.asc() }.with_many(best)?
}

/// Each post with its author, if it has one.
pub fn signed() -> Vec<(Post, Option<Author>)> needs { sql.Db } fails { sql.Error } { Post.rows().with_one(Author.rows())? }

/// Each post with its tags, by way of `taggings`.
pub fn tagged() -> Vec<(Post, Vec<Tag>)> needs { sql.Db } fails { sql.Error } { Post.rows().with_linked(Tagging.rows(), Tag.rows())? }

pub struct Card { pub post: Post, pub author: Option<Author>, pub tags: Vec<Tag> }

/// Several relations at once, for rows that are here already.
pub fn cards(posts: Vec<Post>) -> Vec<Card> needs { sql.Db } fails { sql.Error } {
    let authors = Author.rows().one_of(posts)?
    let tags = Tag.rows().linked_of(Tagging.rows(), posts)?
    [Card { post: posts[i].clone(), author: authors[i].clone(), tags: tags[i].clone() } for i in 0..posts.len()]
}

/// Authors who have something to show, and tags that nobody uses.
pub fn active() -> Vec<Author> needs { sql.Db } fails { sql.Error } { Author.rows().that_have(Post.rows().filter { p => p.draft.eq(false) }).all()? }
pub fn unused() -> Vec<Tag> needs { sql.Db } fails { sql.Error } { Tag.rows().that_lack(Tagging.rows()).all()? }
```

- Each relation is **one query more**, however many rows there are. Never query inside a loop.
- `limit` on the other rows counts for each row on its own.
- `counts_of` says how many there are: `Post.rows().counts_of(authors)?`.
- When two columns point at the same table, say which: `Post.rows().along { p => p.editor.name() }`. Without it, the query fails with `sql.Error.Usage`.

With `auth`, `web/people.blood` has the accounts as a model, so `Post.rows().with_one(Person.rows())?` works too.

## Join, count and sum

```blood web/joins.blood
namespace web

/// How many posts and likes each author has, the most liked first.
pub fn ranking() -> Vec<(str, i64, i64)> needs { sql.Db } fails { sql.Error } {
    let p = Post.f()
    Author.rows()
        .left(Post.rows()) { a, p => p.author.points_to(a.id) }
        .group { a => a.name.get() }
        .having { _ => p.id.count().gt(0) }
        .sort_by { _ => p.likes.sum().desc() }
        .pick3 { a => (a.name.get(), p.id.count(), p.likes.sum()) }?
}

pub fn likes() -> i64 needs { sql.Db } fails { sql.Error } { Post.rows().total { p => p.likes.sum() }? }
```

- `.inner` keeps rows with a partner, `.left` all. Join as many tables as you like. `points_to` is for a column that may be empty, `same` for others. `Post.f()` has the columns of a table outside its block.
- `pick`, `pick2`, `pick3` and `pick4` give one to four things of each row or group; `total` one thing of all rows. There are `get`, `count`, `count_distinct`, `sum`, `sum_real`, `average`, `least`, `most`, and `db.count()` for rows.
- After `.left`, a column may have no row: ask for `p.title.maybe()`.

**For a dashboard.** `sum_where` and `count_where` look only at some rows, so one query answers several questions. `.pick_as` puts any number of things into a struct, by the names of its fields:

```blood web/dashboard.blood
namespace web

@derive(sql.Row)
pub struct Numbers { pub shown: i64, pub drafts: i64, pub likes: i64 }

pub fn numbers() -> Numbers needs { sql.Db } fails { sql.Error } {
    let all: Vec<Numbers> = Post.rows().pick_as { p => [
        p.id.count_where(p.draft.eq(false)).named("shown")
        p.id.count_where(p.draft.eq(true)).named("drafts")
        p.likes.sum_where(p.draft.eq(false)).named("likes")
    ] }?
    all[0]
}
```

- `l.amount.sum_times(l.price)` multiplies two columns in each row and adds it up.
- For a time in seconds, `.group { o => o.at.day() }` makes one group for each day in UTC, and `db.day_text(day)` writes it as `2027-01-01`. A day without rows has no group.
- `s.stock.below(s.low)` and `above` compare two columns of a row.

[The seed shop](https://github.com/tsiresymila1/vein/tree/main/examples/shop) uses all of this.

## All or nothing

When something in the block fails, nothing of it stays. All functions it calls take part.

```blood web/together.blood
namespace web

pub fn move_likes(from: i64, to: i64, n: i64) needs { sql.Db } fails { sql.Error } {
    db.tx() {
        let _ = Post.rows().filter { p => p.id.eq(from) }.lock().one()?
        let _ = Post.rows().filter { p => p.id.eq(from) }.update { p => [p.likes.plus(0 - n)] }?
        let _ = Post.rows().filter { p => p.id.eq(to) }.update { p => [p.likes.plus(n)] }?
    }?
}
```

`.lock()` keeps others from changing a row between reading and writing it. A `db.tx()` inside another can fail on its own.

This needs `db.Session` behind the database, in `main` and in tests: `provide { std.sys.Host, sql.sqlite.Memory, db.Session }`. `vein add db` has put it there. Without it, `db.tx` refuses before anything runs.

## Look at the data

```sh
vein add studio
```

With `vein dev`, `/studio` then shows every table: search, sort, follow references, add, change and delete rows. The file `web/app/studio/[[...path]]/route.blood` keeps it on your own computer. To have it on a server, ask for an administrator there instead: it shows and changes everything.

## An app that has a main

`vein add db` doesn't change a `main.blood` that you have written. Put this into it:

```blood
provide { sql.sqlite.Open("app.db", sql.sqlite.OpenOptions {}), db.Session } {
    let _ = sql.migrate(gen.migrations())?
    provide { gen.App, vein.Runtime } { vein.serve()? }
}
```

If your migrations are written by hand already, keep them and stay with [`sql`](/data), or start the new tables here and run both lists.

## Limits

- A changed key, and tables that point at each other, have to be written by hand.
- Two branches can both have a migration `0004`. `vein` stops and says so: delete yours, and generate it again after the merge.
- `UNION`, `WITH`, window functions and views have no function here: write them as [`sql".."`](/data). `${Post.table()}` and `${p.title}` fit into it.
- The forms from 0.13, such as `db.table<Post>().filter(db.eq(p.draft, false))`, still work.
- With a key of several columns, `T.find(..)` looks at one of them alone. Use `T.rows().filter { .. }`, and `save` as always.
