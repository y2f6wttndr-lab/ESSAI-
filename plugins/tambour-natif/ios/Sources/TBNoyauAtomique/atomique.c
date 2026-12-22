// TAMBOUR — primitives atomiques C11 (acquire/release) pour le seqlock du timecode.
// Le fil audio n'attend jamais : il publie un instantané entre deux compteurs impairs/pairs.
#include "TBNoyauAtomique.h"

uint64_t tb_atomic_load_u64(const uint64_t *p) {
    return __atomic_load_n(p, __ATOMIC_ACQUIRE);
}

void tb_atomic_store_u64(uint64_t *p, uint64_t v) {
    __atomic_store_n(p, v, __ATOMIC_RELEASE);
}
