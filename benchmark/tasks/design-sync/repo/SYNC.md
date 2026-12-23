# Sync rules

`src/notes.js` exports `class Notes`. Keep `add`, `edit`, `remove`, `get` and `list` working as they do now. Add:

- `new Notes({ device, now })`: `device` is a unique string. `now()` answers milliseconds; clocks on different devices can be wrong by hours, and can jump back.
- `export()` answers everything another device needs, as plain JSON data.
- `import(data)` merges what another device exported.

After devices have exchanged exports, directly or through each other:

1. **Same result everywhere.** `list()` is identical on every device, whatever the order of imports, and importing the same data twice changes nothing.
2. **Different fields never clash.** One device changes the title, another the body: both changes stay.
3. **Same field, both changed.** Every device picks the same winner. An edit made after seeing another edit always beats it, even when the clocks say otherwise.
4. **Removing.** A removed note stays removed when old data arrives again. If another device edited the note without having seen the removal, the note comes back with that edit.
5. **Tags are a set.** `tag(id, name)` and `untag(id, name)` change one tag. Tags added on two devices are both kept. Removing a tag only removes the additions that device had seen.
6. `list()` is sorted by creation, in the same order on every device. Notes added on one device keep the order they were added in.
