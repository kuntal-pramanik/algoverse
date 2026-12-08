---
paths:
  - 'src/app/features/**/state/**'
  - 'src/app/core/**'
---

# Signal stores

- Stores are plain `@Injectable()` classes built on signals – no NgRx, no RxJS subjects for state.
- Private writable signals, public readonly views: `private readonly _x = signal(..); readonly x = this._x.asReadonly();`
- Derived data uses `computed()`. Mutations happen only through intention-revealing methods
  (`push(value)`, `selectAlgorithm(id)`, `randomize()`).
- Feature stores are provided at page level so state resets when the user navigates away.
- Application-wide state (theme, catalog) lives in `core/services` with `providedIn: 'root'`.
- Every store has a spec that exercises its public methods and checks resulting signals.
