#ifndef TB_NOYAU_ATOMIQUE_H
#define TB_NOYAU_ATOMIQUE_H
// TAMBOUR — échange atomique sans verrou entre le fil audio (TCDecoder) et la minuterie du timecode.
// Seules deux opérations sont nécessaires : un compteur (seqlock) et des drapeaux 64 bits.
#include <stdint.h>

#ifdef __cplusplus
extern "C" {
#endif

uint64_t tb_atomic_load_u64(const uint64_t *p);
void tb_atomic_store_u64(uint64_t *p, uint64_t v);

#ifdef __cplusplus
}
#endif
#endif
