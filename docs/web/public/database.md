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

@derive(std.Name, std.FromName, db.Choice)
pub enum State { Draft, Shown, Hidden }

@derive(sql.Table, db.Model)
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

| Conditions | |
|---|---|
| `eq`, `ne`, `lt`, `le`, `gt`, `ge` | compare with a value |
| `between(p.likes, 1, 10)` | from, to, with both |
| `among(p.id, [1, 2])`, `outside(..)` | one of these, none of these |
| `contains`, `starts`, `ends` | a part of a text, in any case |
| `empty`, `filled` | whether there is a value |
| `all_of([..])`, `any_of([..])`, `not(..)` | combine others |
| `has`, `has_none`, `within` | by [rows of another table](#rows-that-belong-together) |

`db.eq(p.author, .None)` finds rows without an author. For anything else, a condition can be written as `sql"${p.likes} % 2 = 0"`.

Before the last call, `.sort(..)`, `.limit(n)`, `.skip(n)` and `.distinct()` shape the answer. `db.empty_last(p.author, db.asc(p.author))` puts empty values at the end in both databases.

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
- `upsert` writes over the row with the same value in a unique column; `upsert_on(row, [t.post.name(), t.tag.name()])` in several.
- `insert_new` adds a row unless it would be a double, and gives `None` then.
- `update_back` and `delete_back` also give you the rows.
- `update` and `delete` without a filter fail. `.everywhere()` says that you mean the whole table.

## Rows that belong together

`references` on the models is all that relations need: nothing else is declared.

```blood web/relations.blood
namespace web

/// Each author with their three most liked posts.
pub fn front() -> Vec<(Author, Vec<Post>)> needs { sql.Db } fails { sql.Error } {
    let p = Post.c()
    let best = db.table<Post>().filter(db.eq(p.draft, false)).sort(db.desc(p.likes)).limit(3)
    db.table<Author>().sort(db.asc(Author.c().name)).with_many(best)?
}

/// Each post with its author, if it has one.
pub fn signed() -> Vec<(Post, Option<Author>)> needs { sql.Db } fails { sql.Error } {
    db.table<Post>().with_one(db.table<Author>())?
}

/// Each post with its tags, by way of `taggings`.
pub fn tagged() -> Vec<(Post, Vec<Tag>)> needs { sql.Db } fails { sql.Error } {
    db.table<Post>().with_linked(db.table<Tagging>(), db.table<Tag>().sort(db.asc(Tag.c().name)))?
}

pub struct Card { pub post: Post, pub author: Option<Author>, pub tags: Vec<Tag> }

/// Several relations at once, for rows that are here already.
pub fn cards(posts: Vec<Post>) -> Vec<Card> needs { sql.Db } fails { sql.Error } {
    let authors = db.one_of(posts, db.table<Author>())?
    let tags = db.linked_of<Post, Tagging, Tag>(posts, db.table<Tag>())?
    [Card { post: posts[i].clone(), author: authors[i].clone(), tags: tags[i].clone() } for i in 0..posts.len()]
}

/// Authors who have something to show, and tags that nobody uses.
pub fn active() -> Vec<Author> needs { sql.Db } fails { sql.Error } {
    db.table<Author>().filter(db.has<Author, Post>(db.table<Post>().filter(db.eq(Post.c().draft, false)))).all()?
}
pub fn unused() -> Vec<Tag> needs { sql.Db } fails { sql.Error } {
    db.table<Tag>().filter(db.has_none<Tag, Tagging>(db.table<Tagging>())).all()?
}
```

| The rows on the left, each with | From a query | For rows you have |
|---|---|---|
| the rows that point at it | `.with_many(..)?` | `db.many_of(rows, ..)?` |
| the row it points at | `.with_one(..)?` | `db.one_of(rows, ..)?` |
| the rows on the other side of a table of pairs | `.with_linked(..)?` | `db.linked_of<A, Pairs, B>(rows, ..)?` |
| how many point at it | | `db.counts_of(rows, ..)?` |

- Each relation is **one query more**, however many rows there are. To go deeper, call `many_of` again with what you got.
- The other table can be filtered and sorted. `limit` counts for each row on the left, not for all.
- When two columns point at the same table, say which: `db.table<Post>().along(p.editor)`. Without it, the query fails with `sql.Error.Usage`.

## Join, count and sum

```blood web/joins.blood
namespace web

/// How many posts and likes each author has, the most liked first.
pub fn ranking() -> Vec<(str, i64, i64)> needs { sql.Db } fails { sql.Error } {
    let (a, p) = (Author.c(), Post.c())
    db.table<Author>()
        .left(db.table<Post>(), db.on_some(p.author, a.id))
        .group(db.col(a.name))
        .having(db.count_of(p.id).gt(0))
        .sort(db.sum(p.likes).desc())
        .pick3(db.col(a.name), db.count_of(p.id), db.sum(p.likes))?
}

pub fn likes() -> i64 needs { sql.Db } fails { sql.Error } { db.table<Post>().total(db.sum(Post.c().likes))? }

/// Whole rows of two tables.
pub fn pairs() -> Vec<(Post, Author)> needs { sql.Db } fails { sql.Error } {
    db.join<Post, Author>(db.on_some(Post.c().author, Author.c().id)).all()?
}
```

- `.inner(table, on)` and `.left(table, on)` add as many tables as you like, to filter, sort and group by. `db.on_some` is for a column that may be empty, `db.on` for others.
- `pick`, `pick2`, `pick3` and `pick4` ask for single things and give tuples; `.total(..)` gives one thing for all rows. There are `col`, `count`, `count_of`, `count_distinct`, `sum`, `sum_real`, `average`, `least`, `most`, and `db.expr<str>(sql"UPPER(${p.title})")` for the rest.
- After `.left`, a column may have no row: ask for `db.col_some(p.title)`.

## All or nothing

Every `db` call and every `sql".."` inside the inner block belongs to one transaction, also in the functions it calls. When something in it fails, nothing of it stays.

```blood web/together.blood
namespace web

pub fn move_likes(from: i64, to: i64, n: i64) needs { sql.Db } fails { sql.Error } {
    let p = Post.c()
    sql.tx_write(|mut tx: sql.Tx| -> () {
        provide { sql.InTx(tx.id()) } {
            let _ = db.table<Post>().filter(db.eq(p.id, from)).lock().one()?
            let _ = db.table<Post>().filter(db.eq(p.id, from)).update([db.add(p.likes, 0 - n)])?
            let _ = db.table<Post>().filter(db.eq(p.id, to)).update([db.add(p.likes, n)])?
        }
    })?
}
```

`.lock()` keeps others from changing a row between reading and writing it. In SQLite, one transaction writes at a time anyway.

## Limits

- A changed key, and tables that point at each other, have to be written by hand.
- Two branches can both have a migration `0004`. `vein` stops and says so: delete yours, and generate it again after the merge.
- `UNION`, `WITH`, window functions and views have no function here: write them as [`sql".."`](/data). `${Post.table()}` and `${p.title}` fit into it.
- A key is one column. For a table of pairs, use an `id` and `uniques`.
- There is no window to look at the data, as Drizzle Studio is one. Any SQLite or Postgres program opens the database.
