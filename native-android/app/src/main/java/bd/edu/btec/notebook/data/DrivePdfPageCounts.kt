package bd.edu.btec.notebook.data

import android.content.Context
import android.os.Handler
import android.os.Looper
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.setValue
import kotlinx.coroutines.CancellationException
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.sync.Semaphore
import kotlinx.coroutines.sync.withPermit
import kotlinx.coroutines.withContext
import java.io.ByteArrayOutputStream
import java.net.HttpURLConnection
import java.net.URL
import java.util.concurrent.ConcurrentHashMap

// Auto-generated total page counts for Drive PDFs (instant display before opening)
// + lightweight HTTP Range header detection (64 KB) for all other Drive PDFs
object DrivePdfPageCounts {
    private const val PREFS = "btec_pdf_page_counts"
    private const val HEAD_RANGE_BYTES = 65536
    private const val TAIL_RANGE_BYTES = 131072
    private const val MAX_FALLBACK_BYTES = 262144
    private const val USER_AGENT = "Mozilla/5.0 (Linux; Android 14) BTEC-NOTEBOOK-Android"

    private val mainHandler = Handler(Looper.getMainLooper())
    private val fetchSemaphore = Semaphore(3)
    private val inFlight = ConcurrentHashMap.newKeySet<String>()
    private val attempted = ConcurrentHashMap.newKeySet<String>()

    var version by mutableIntStateOf(0)
        private set

    private val PRECOMPUTED: Map<String, Int> = mapOf(
        "1-0IkL-_DNd-m7-02-Lkf3tSLkRWdvnWL" to 13,
        "1-FH1-YN2CpFhX7w_pj4vr1RQgsy7VfGq" to 5,
        "1-GPnw-D852baVCr9ZnDLAz_qNv_IM2bo" to 58,
        "1-KIbPrJ2GgmOSxa9GhRP5aYovL7RKBIG" to 10,
        "1-lMlgnavnKU3M662kbOSbUkBCpuVZENy" to 5,
        "10B4UUw1Ef1CTmZobLQz6UKfHxLW73Gwv" to 21,
        "10eCYf7YiVPXCa1U_Je4yvwCEeybAdQPT" to 8,
        "10feM7cbYvTKk-7GAMpIfkTuevq6m_sdF" to 6,
        "10tUWnp7ktf7-yrxZXgYVv54-8p-DU17j" to 29,
        "11LI2oAMe6HQTsVMWbrMwgQpRboY3KCef" to 18,
        "11kl-LexJSaASTz8lgnDWeIbReW0rdaoV" to 2,
        "11xfQ12QXySPDIlkH90WBNN1XrHODCHgo" to 25,
        "122Af010JnONN2YiDJx0JK9ElW-jH9tqh" to 1,
        "12BG6Od-L4kB8hYofuuuegd1C-Wp8U3X0" to 11,
        "12WFrz_nt2xiLrEz4jPHZdy15TL9pzbdI" to 12,
        "12xT7ETcLOlMM0ZviEFsIbIr8EtHbwVnk" to 57,
        "133c3ta3bMul0kUJJgWQhX9lxEvL3zt0c" to 54,
        "13Gya0vIZXkjb92hTtyVdgzECgaQU6ZzX" to 5,
        "14SEXM4cry78EE636ZWO0BkUUdBtO4t13" to 5,
        "14Ul2SGD9nPlx-y_bTantXN20SGkqHxU0" to 18,
        "14cjwlw4YIWTNny23G2nxQ4qKhXwl76vQ" to 2,
        "14fdP8KlIVJtaG9O390qxrLPiNnoaPa04" to 51,
        "14lbaCHWt68SvuFNiJMLKxytx4IFeeqNI" to 2,
        "158R6QMCsSLdQiJBhTEZoh1pPgr0fNMgZ" to 11,
        "15IQzyVwDb2BEYy9DN9xsaonKwMRY8b1X" to 27,
        "15SKSjFgHZnhYrvkN0ZEP9BVvey9IogQI" to 10,
        "15eFrI5QnPmg1vmyrdAYIN4BzuVrXvHP-" to 20,
        "16jlGGl0vICkKvGGvhCGoFUFYq4jKYOA_" to 25,
        "17D5_K78BdpmyNIEfu9L4Cvrvp6xHab4_" to 3,
        "17QoKXNdnyUNhz48aDzTrzhrCHpKz5BXT" to 7,
        "17TfyhI8FYbu20Wsq2ODTFJ9xsVxOSyqz" to 58,
        "17ol6n9FNbIn7RJF41WV_afJGmcOc8c8K" to 23,
        "17xYSkWVbijh8cAouP-AE0M7FM7pJt4F5" to 5,
        "17xj5DArWka3dDkNPHKpwtn55oPL7sCyB" to 3,
        "185NSGsDXfZFOo8ZhE9agql1JMUyAJWbB" to 10,
        "187y9vV0O4J5kf-tbqdp2zTci1x_Xafdv" to 5,
        "18ELnd3wxY6zd6Zqzii983SAUjlDNq5Ll" to 6,
        "18K3jGAKC5fRDDpuGYtmCWyDhggsVb-TX" to 2,
        "18ax7rUyh8szk1zIqFN-2i9pV7Szlmem6" to 5,
        "18ocCQI8Sw1pzEfdJgfpq1V0zwhExN3iW" to 22,
        "192KzWD4SUoR2EXOznhl9bmoUkCjlzKKO" to 5,
        "193lBxPfi_jjbd39qwvWtEi1Z7cgJqbYB" to 17,
        "1984Y18CxSt1xqwsZ47R8TQ49TXGzDsvA" to 3,
        "19Oj_h4_vz-f20I8pm7YfSFYT2lGFJg9C" to 23,
        "19XQkzCGNzraAjweVGhrq6uj-y9T7dou5" to 34,
        "19alwEpQkLDqqaQmc7Tc30fo3zU9Qw16e" to 8,
        "19gyEy9SAihbvYueYpYC_gxEPn9li4EfG" to 3,
        "1AyurHquHuC7rxOgKY8yXhB5LcLfYs10V" to 17,
        "1B92249KC3pLXeZn95nrhMIUQ4Y2ueDMV" to 4,
        "1BSiAQXRMPTF_tHCTv0uowdCnYwGeucL2" to 2,
        "1BW18KsxAKfgT0gO2izIkD9xVW18DQHSZ" to 2,
        "1Bik0CQdNUyNT57znJ4llRVA9zHHuH5OH" to 7,
        "1Bixu9aFyALNqwVyci-C2qXSlKz5dWeuD" to 29,
        "1Bk8UqhbIy-nimECaL4eEKz9vGCoZbHn5" to 11,
        "1CVVYBjJabpNHELkaXJCqx5w27AZKGCYQ" to 18,
        "1CZtQMu3u5vjzGj8KKDOt032oLlXdVIBU" to 5,
        "1Cihk9byZoUb49D5BgNU6epWFQPUpPeJ8" to 23,
        "1CmOyWbsOl8vmJEIaTEbCqCqjRTYGGe9W" to 3,
        "1CxB0lgAEmQQHeNsVjddV1h6qhsZ-xZOf" to 1,
        "1D6qKFaPFErZUyPNdNdSbJoMi9rNj4b-R" to 8,
        "1DEmu3dMrZyCotBAMBQE7ZD7psT1LCg6P" to 46,
        "1DxBwbbA9oz4rKgq815Rqb5X2t-z6b-hc" to 9,
        "1ErlEC5lHBx3GOM8LPEJSKK3LvT9-7fwM" to 33,
        "1F5zjFWb3H2lTVW-AXEiQwHWlXLiqRqNM" to 56,
        "1FDq72_fHRXebmiJcTXbbbpPAjyxPuHAh" to 7,
        "1F_ensAA0Zi_zqjwmw1dOQpOVOqdDIpHA" to 8,
        "1GCUPn3RYPzfOETTCeH-7sPZ3M7taOtKp" to 8,
        "1GKzoN4RadUjJIQbn1Fldk3xAYarsBL-w" to 18,
        "1GxkzvN060gNsa6pE9nu0ccEoZkBq8eCB" to 25,
        "1I7xdDHfhTglNBxoYHFvCc-tAGjlsVZFP" to 3,
        "1IsVu9n0m-20IFO5g3WwnFoZ4x__l1m32" to 11,
        "1JLMJPcqUjJbTxLyKyiGq5hsUIk7gDVmJ" to 40,
        "1JYKnEuga9Qqg73Tyb9MYpKFzjm5o98xW" to 9,
        "1Jb8dxaNNuANezekwazuaCg9NIzXNVIAT" to 3,
        "1KDJ-jdoiI_U7MGBxBuKZuy4VUWIbJ40S" to 10,
        "1KGR01RMbXY0GngOSpKSglGJwgGTOZ3XI" to 86,
        "1KOWca6k5gwFkoFxsgYxIUdYp-alPX4Na" to 5,
        "1KYXz0pbAt2pxZkmdvc19hbAtZbuOr5jQ" to 4,
        "1KZQpfQ9XnB8iLNExHwrsqRaKb_o3KN0B" to 15,
        "1KfPmqeZXq7ps2Xy5PbqoGzfR0Ruhhife" to 6,
        "1L-h_wWXVwY6qyzay8XyZ92_2p7jtvpxX" to 14,
        "1L2UBnnq7LAwTzeJz0ehRXMlAq2xA6kRt" to 6,
        "1LXEDDz4NPrl1HWGMLArv5sYDQ8fFN_wv" to 8,
        "1L_Hun0L5x1cUPKxRN3Cm7sjhAbz4mRiC" to 4,
        "1Lm8NFBm3vmoky5JM6RdAAILAQpM734BA" to 25,
        "1M905yLQ3btpKUibdiniMoYVBs0T5MUA2" to 11,
        "1MFzgrJfXmOZ_OxY7zBgv2Bb7V7NbYSW9" to 4,
        "1MLEVJZMQCQbxEOT3oa7Z70Wk3_bfx0CS" to 42,
        "1MLZHM8M_NZBK5ef1cN4bsfAKWNT5JAJ-" to 32,
        "1MX0QUItzGHjkEJ6qRqDR-gukl7fBbBSR" to 5,
        "1MlfhnvXmYQgzUyfblBq27YbMx0-qONf6" to 3,
        "1P4WhyPdAfTVBeIVBTvYsW_R49s03wxab" to 10,
        "1P4t_iG8mwHlu_0TmkaWgTL819VYL2pdW" to 27,
        "1P7JDMTvcD6NQIWLeutPHMFsZjEY0Y9ys" to 30,
        "1PE-qJW31go8zmtYylGWM4GT37GluGDZK" to 12,
        "1PJyy8GFDz-mjIXxai-7tOge-afF8uY6p" to 10,
        "1PcYlOlgOLWjlfvIebztsb5jweer3N70m" to 6,
        "1Pye_hiuTOeIF77_2CY5qtNRzJ8xj7LF0" to 3,
        "1PyxN-c9zgd9SMWZOlz2oec_gYpos9Wn9" to 2,
        "1Q0cSdM4sMNiYsB5N7TUA7sEHXeEZK9Nf" to 20,
        "1Q32daclUANz04HqCvu0mMhzqnAbQrubx" to 45,
        "1QMlh9EqJfyi9SUCquRRqJE63coYNPMna" to 7,
        "1QPLiT-Is9AfCLPdxbWA1tT3Z-TUhX7wt" to 13,
        "1QV9dfF2mfffd_sc9vbR31jdIPf3tCYfw" to 8,
        "1Q_FYezeM_EnwHCg6ehbjE9egFLv7GcOO" to 5,
        "1R4-tWj8_SQfIDMUtSG2MwFYH0QmSAXVI" to 4,
        "1REW9bp-Gqdggcz9HE0lXPe33quA5ZK6d" to 5,
        "1RWa2clt1TjmxsYEIYlRWHfe1isq9YmsM" to 47,
        "1RbiA3KghMp9Ozx1FgxElU2pBMTRTjh1S" to 24,
        "1RwYnqPgALdmaxJMrbJzBOsphDV_MW3ZE" to 5,
        "1Rx6vZkUVSjt9gXyD5cq7N4SEkyckyYKG" to 2,
        "1S7o7u9JBGCIVIzZwDGk3hbv2r40WFsxY" to 9,
        "1SONussMNF5mrYdCFyqi5GzYruME0jz3J" to 12,
        "1TIT9lctbekRqGWXO9_zn4zr_Ps-IZsDR" to 16,
        "1TWo-et9c1ouEOw-kMQ5tZw8s3plAVo5X" to 2,
        "1T_XL7U899eY5brhXlNqB2-q3NE495ZX8" to 27,
        "1UIUQ5l1XUfXRpV_iBjwjokUHDT6Tz9LA" to 7,
        "1UIgI1dJQ0j_zX9oWD4vPf0LHxuPVHzcI" to 10,
        "1Ub2VTQ_GKXhOSkfnS35bnCTEgimyvvlM" to 4,
        "1UdG-LrvHlSeVhQYE-g--tmc9TuzMdN0u" to 4,
        "1UhcwODiFtMDTOkk_Xf3_6genuPrHfqiX" to 5,
        "1VJIG-l0LpjZTzE4p8rvZLaKR4VJ_bfcX" to 22,
        "1VlKFtJle2ltZQVnZL4FjreMYbQjKYHOi" to 39,
        "1Vy3kMn64ojXzhnFxBcuxuJSf4BUpteHg" to 8,
        "1WmMHT6D7V-Al9qGMNKAmerUHTRF0YAy_" to 18,
        "1WmmDtafZiE1C43IO_q_NLGJxYOHsqM1C" to 57,
        "1Wv10hDRUKr6rEXt4mY4lgtcPyFNULRYO" to 9,
        "1WwkDoPP69hfkoDwfo4vPxrH4bq1mAmLg" to 29,
        "1X3slSyLvxgPruH5Y5zAMQzJ8Kaw4FyEd" to 8,
        "1X5iW-RHVqaFC3shygY1w7_N2-lZ94oAh" to 5,
        "1X_a1raltxtOmkhhG622qPwpas2jDfGvF" to 3,
        "1YQJyyw7fN1HLDuOrsxubWa0kVZcTk8Y_" to 8,
        "1YkZ6jCVzNoxyDo-sswFBsvFJKGmBCvtT" to 8,
        "1YmDD4WbL8Bnpr7IR0u6wKCsuqg2dFLV0" to 12,
        "1Yms6qlRFiAJ5J6MQMQeQKGunpXY_bOba" to 803,
        "1ZCa11lpKa6gUQQ1uKdq2J1p9WXFFOsig" to 3,
        "1ZD4P2P3fYxecvrFl-Xv3vkR1hyjMmJsf" to 10,
        "1ZFL28nmh5QbNh_jlluUHGApGRvajXqjo" to 28,
        "1ZLMvuNWnJV__fvSWd6tIdW2lumGeJEmy" to 9,
        "1ZNAuOHI_wXNG2z5EzoNpYJ_tHr0NrEWT" to 53,
        "1ZWclaAsDy9ZrFwl_tbDOumZinDihsdfV" to 12,
        "1ZdnVnlSi00YIPFuQ4foavze-5OcN7AHD" to 7,
        "1_-X9UQMjw7-8DdE9ezWTvufbTBAMdlRv" to 40,
        "1_BhHgkUM-G1ibZr8wZMXnJ8DS8LLplB3" to 16,
        "1_l8nfC1ELtp1auyKTBIVKHV8bqPsTgSQ" to 4,
        "1_nwyDZ7YklQakT2XGUh3sIVkpDr4t8_c" to 2,
        "1_tO5Ln1ZRBybllkQRMVzRCcSIcFHqjM0" to 19,
        "1a75WZTQpT6Cd4F-cIfSMSo9Lst87mZn4" to 7,
        "1atlhbQ60Q5InFcRQJ8xnGwNFo7cTyHd2" to 20,
        "1bFlBVIceTX4ldDS6mRKiWKCFx1CuWcfG" to 7,
        "1bMlv1gLspCpLeJswRchVGAgTtiRDAdZO" to 44,
        "1bNct5rdtJIaAzLRRTfaMFZzhjJUttTEP" to 45,
        "1bjHrprPWLporNF0NOm_5dk1VL17vthmi" to 4,
        "1c__mWlHa-b69EITHzVnK_waWmLywzi8-" to 9,
        "1ceLSxGY4FyqY6NGrFg072VDoCLZs15VR" to 5,
        "1cg8qTiq1epeBOllmYkh2ebDyL9OcflHP" to 6,
        "1dEslYY_u9h9jfpQ-iisMy5d_G1XFwj_O" to 29,
        "1d_LyHx2AudMIO0FJNU0zalG25rOgthA0" to 5,
        "1dn8WTjIz1ubk25c_uCOR2cw550P7rJsM" to 25,
        "1do7R4x0Snz8XINnCh0B0ra57lAZL66bW" to 18,
        "1dz_vnQK2SkTKUliQK7dnhLntuqLNTJ6p" to 14,
        "1e3hSWUMP_u-4R59sXXgcqPdmrEaq7zxv" to 4,
        "1eL0bjkjYBUvpo5jyVaWLplyqjqXz4ps8" to 5,
        "1efYh13fFAefVLdA_9NqFQMql0qMn7fzi" to 38,
        "1egNO3LZncNhZCfSMWmIqLwdzbGq8N4fD" to 4,
        "1evLaCsDuwc90qB6TQXg7N-9seuqfln9u" to 36,
        "1fBFghhiaTN_L5I7xeWDXBKBBrcYjWqwE" to 4,
        "1ffY-zHi9Dqm5YwOcsnTCAh49xd-sFV6A" to 7,
        "1fuTdZeC3zRyl6Zqdv8T1ZxGG7Hzt5Zkp" to 11,
        "1g-pOLMsXPkR0zYkLRhL-D-l5wMhG6VRT" to 2,
        "1g2dKRJhBpcAb-4izFLOr6IP49Z0UzmHB" to 124,
        "1h-zwR4Z8zzd9Gf2_xAE3al5uJBD679Sh" to 121,
        "1h3RuUekRD9BNYw2URDmKKQajRuXNqv9U" to 8,
        "1hCSGFUwySaVWPucmB9-z53iVlkJ3NHZ5" to 8,
        "1hGAWgzxq9tEcRwI4pYdY4t_FkgjaMod1" to 9,
        "1hQ9jDQqCTW_sfWbe8Q35DhgZs32BL5-7" to 4,
        "1he-L6DxpOTtBPp0PmoDblk-9ju08958B" to 4,
        "1hoZUZ5cYW1zTKUWNQb2AAzTwdNyw3VXd" to 5,
        "1iata9Rf8f4yjFAgB9qzsc7iq_BDf0C-R" to 10,
        "1ihKOHw1Pe8HlGL6H9jLu-ctZvd75o1Eu" to 8,
        "1j9NjveGYC1eo-HP6-4qQIlascN-LWsUK" to 4,
        "1jOS0r7B8ZzS1SqG3D90qoOsFxiKLb5vT" to 4,
        "1jQ2q6h340Rp_Oxsk6x_JEkmD9O-kTWCG" to 4,
        "1jR4o1utMyC2qPrG3ZvxgE7KYcEGyHJGG" to 16,
        "1jS02ShPDf66sQbykaZ7FQRyXQTjgWViu" to 57,
        "1jjTYnwjOTRuY0z1z7ceQ0TW4tSPtIWjq" to 28,
        "1k1-Yn5ZB0mV7Ceb_zSbdUT8kxupFSvIL" to 40,
        "1kIkhC1qWByB4jeaDxTqwmzAk5E3hRKE6" to 6,
        "1kS5PtDyHjrt7AOpKBU0M4b8yOAzsL4OQ" to 3,
        "1kivK72qK0xaVckr_Jlzddo0JMyKratQm" to 8,
        "1kvDNtTIfcTIrfTVG8s5goboNI2YhMb4W" to 5,
        "1lJjuIkdb8tUecFqUYTKlaZMeTnbNaRz1" to 11,
        "1lJojD0v2jazjSS8wERbmmckhJJLkNVuF" to 8,
        "1lKXxeUgv35Qs22ehWmhYMrQBzrP2Oga4" to 4,
        "1lg8ERoWe0vEcoVyMM0TwVxmM7v1T9CQc" to 8,
        "1lgySijf-Wi6DYsHBD1mDtJiXFj4ijdXd" to 6,
        "1luT_PVE8ZzXcWZj_ziw_zWnDS-fvJ821" to 5,
        "1m5RBVjysX4rsjXj34o8DDVGC-3BEebF_" to 5,
        "1mIW4S2x4aHw5FRGV8-ZWV7twpVmOejOn" to 66,
        "1mLnT-P0KR7mp2m2m-g4AbshQDwmmZVeM" to 6,
        "1meV5YXvBe7BCFuzu5oSv_LKWw2vitk38" to 3,
        "1mk7bXkF-xCSXlhEzAUcTuEtKcZUS4ywO" to 10,
        "1mxtOQzidmH8wt_tc5Ecid6P9JRsSgaj4" to 23,
        "1nMt3RkgoMeJKRPmuWndQL9zkJf94J_D6" to 6,
        "1nPh86S2-wU44x4u0cpLEX3lZGWF8jVdK" to 18,
        "1nwQ86erwOvdleaiu4oTAFNch_0rSvGQw" to 6,
        "1oHg0BPQVhUjKvmBrZ11qh0yTZAM1mD8x" to 4,
        "1oJsKl1xGvJaJ7IultDUw3xP_kjKJueKv" to 11,
        "1pWVQ7I4jJGIbMExX_plJH8W42RhLUE-N" to 50,
        "1pYc_0udN4J_oqqwummE33SbcIc3Qc0Ru" to 5,
        "1p_ERC2tMGdhIvfD2TdgvN3TiWjkEjH6U" to 20,
        "1pbXQZBZpNwyZ2yGUM0mwoSwXXAUnauNk" to 10,
        "1phFFY_XelnEjJ7C80NjDPF5tj0TG_NYH" to 1,
        "1q-WSPsgrmbsZP5N91jNdnsUpCgRShWLQ" to 18,
        "1qOwRJqm7urpdY4iWJ5sZ0Wo-P_hNhxnu" to 8,
        "1qWFGdP-vCBRUj6KsDiYET0PTNJ6STPGM" to 3,
        "1qfklEn6Wn5cjmmJfVlTrUeTZBEe6MrzV" to 17,
        "1qvzUPoCVpoKks7R5oqXzO2UU1Cxr9Oyh" to 25,
        "1r2kAW5ghfGWtAd3J5Kw7z5lwFaEeu3DK" to 12,
        "1rXRembLpedZ542DotL7Fi6ghEsfKM1Uq" to 10,
        "1sdj0_IWCkqm-dzAFW1yieYsDVOdvUAG4" to 13,
        "1tGAwJMk09ykGBbxZ-GYRu7L6my8VO5lO" to 38,
        "1tISIRrwrEkkQB-Uu6dFsjw-9Ps51bX4G" to 18,
        "1tP5dvaDHcL-olxt05rMSBxYkG2pfoWGy" to 24,
        "1tZlLGQN6bpglYI2tDG2r4vJzL24GKosQ" to 82,
        "1tvoOYfqfvWT1MBZHyJf2U5QkSzvb8g1q" to 6,
        "1u0W25p9o0VsV0GE2mRLnr_veEhfXg3iL" to 9,
        "1u3oMX-Zo6ROLW8_TIJMu5IMK3valHcrB" to 4,
        "1u7a-oKZy3f69epUyxY8hrTYGf6ll6X5L" to 14,
        "1uCOBJhPuSETj67xD3XbRi5oNL0mTGxyB" to 28,
        "1uPrTjScA59ZiISrZ4MBunFTOU2Qka_6W" to 29,
        "1u_KM_x--gXHrcmlAK3aPO_VS_h3XVgKA" to 3,
        "1uehhILYy1pWOkROryywVfLg_elfGaWM3" to 4,
        "1uhknKcKj57D5qybQhKZ8PCSdNHS81gpK" to 8,
        "1urPlp1JrfB8ca1Op1AYQkh3jdbDGadUK" to 17,
        "1uxLajakYAtq_hEz-zv1hCksihCTs0YCF" to 16,
        "1vZ_Vq6c9Z2AH8rASHHMle6S2EKUzt9tT" to 7,
        "1vhE_6kJBnDV8PX3AQ5MoDX9tAS-fGA8-" to 10,
        "1vxUOIwv-4ETUTOQofqx4SgUZvD9CCods" to 15,
        "1wYAqy8QWvw_HalqXOxEDiX9dcth33lv6" to 8,
        "1w_KB8q7Ob9jZDhu29CKpzjKjiQ3RfzMu" to 38,
        "1wmWC_JWVFvoNgu8EAgj652hqrbpX-LUk" to 9,
        "1wsg9HZ79rlGGwBx4CzTWsiHWKrIBTBvH" to 9,
        "1wv4QPm-4Tiost7OIdpX7H1JRxd7yaftW" to 2,
        "1xe1AWSP8MTvppeWrLJB3V6dQdszmrPfq" to 53,
        "1xhfYYNyRHVkm4W-4YdI3x4Nqkxs6zvz2" to 38,
        "1xn4KCkvJjy7pQMRb3GpDy7n7-6GDnQzu" to 3,
        "1y680WzyqV3r3MyDkWpVWjYJByG9UQN2n" to 25,
        "1yrqu1SJcgiM0nPj17c32VbA-rX4c2bV9" to 20,
        "1ys96BQbFpgrsA-XvzpQ7ziZiNdrs2-FX" to 4,
    )

    private val LINEARIZED_N_RE = Regex("<<[^>]*?/Linearized\\b[^>]*?/N\\s+(\\d+)", RegexOption.DOT_MATCHES_ALL)
    private val FLAT_DICT_RE = Regex("<<(?:(?!<<|>>).){0,2500}>>", RegexOption.DOT_MATCHES_ALL)
    private val TYPE_PAGES_RE = Regex("/Type\\s*/Pages\\b")
    private val COUNT_RE = Regex("/Count\\s+(\\d+)")
    private val PARENT_RE = Regex("/Parent\\b")
    private val NON_PDF_DESC_RE = Regex("^(PPTX|PPT|DOCX|DOC|XLSX|XLS|ZIP|RAR)\\b", RegexOption.IGNORE_CASE)

    private val DRIVE_FILE_ID_RE = Regex("drive\\.google\\.com/file/d/([a-zA-Z0-9_-]{10,})")
    private val DRIVE_QUERY_ID_RE = Regex("[?&]id=([a-zA-Z0-9_-]{10,})")

    private fun extractDriveId(url: String): String? {
        val m1 = DRIVE_FILE_ID_RE.find(url)
        if (m1 != null) return m1.groupValues[1]
        val m2 = DRIVE_QUERY_ID_RE.find(url)
        return m2?.groupValues?.get(1)
    }

    private fun bumpVersion() {
        if (Looper.myLooper() == Looper.getMainLooper()) {
            version++
        } else {
            mainHandler.post { version++ }
        }
    }

    fun resolve(context: Context, url: String, explicit: Int? = null): Int? {
        if (explicit != null && explicit > 0) return explicit
        if (url.isBlank()) return null
        val prefs = context.applicationContext.getSharedPreferences(PREFS, Context.MODE_PRIVATE)
        val id = extractDriveId(url)
        if (id != null) {
            val savedById = prefs.getInt("id:$id", 0)
            if (savedById > 0) return savedById
            PRECOMPUTED[id]?.let { return it }
        }
        val savedByUrl = prefs.getInt(url, 0)
        if (savedByUrl > 0) return savedByUrl
        return null
    }

    fun save(context: Context, url: String, pageCount: Int) {
        if (url.isBlank() || pageCount <= 0) return
        val editor = context.applicationContext.getSharedPreferences(PREFS, Context.MODE_PRIVATE).edit()
        editor.putInt(url, pageCount)
        val id = extractDriveId(url)
        if (id != null) editor.putInt("id:$id", pageCount)
        editor.apply()
        bumpVersion()
    }

    private fun parsePagesFromPdfChunk(bytes: ByteArray): Pair<Int?, Boolean> {
        val text = String(bytes, Charsets.ISO_8859_1)
        val lin = LINEARIZED_N_RE.find(text)?.groupValues?.get(1)?.toIntOrNull()
        if (lin != null && lin in 1..9999) {
            return lin to true
        }
        var maxRoot = 0
        var maxAny = 0
        for (match in FLAT_DICT_RE.findAll(text)) {
            val dict = match.value
            if (!TYPE_PAGES_RE.containsMatchIn(dict)) continue
            val count = COUNT_RE.find(dict)?.groupValues?.get(1)?.toIntOrNull() ?: continue
            if (count !in 1..9999) continue
            if (count > maxAny) maxAny = count
            if (!PARENT_RE.containsMatchIn(dict) && count > maxRoot) maxRoot = count
        }
        return when {
            maxRoot > 0 -> maxRoot to true
            maxAny > 0 -> maxAny to false
            else -> null to false
        }
    }

    private fun fetchRangeBytes(urlString: String, rangeHeader: String, maxBytes: Int): Pair<Int, ByteArray>? {
        var conn: HttpURLConnection? = null
        return try {
            conn = (URL(urlString).openConnection() as? HttpURLConnection ?: return null).apply {
                connectTimeout = 8000
                readTimeout = 10000
                instanceFollowRedirects = true
                setRequestProperty("User-Agent", USER_AGENT)
                setRequestProperty("Range", rangeHeader)
            }
            val code = conn.responseCode
            if (code != 206 && code != 200) {
                runCatching { conn.errorStream?.close() }
                return null
            }
            val ct = conn.contentType.orEmpty().lowercase()
            if (ct.contains("text/html")) {
                runCatching { conn.inputStream.close() }
                return null
            }
            val out = ByteArrayOutputStream(minOf(maxBytes, 65536))
            conn.inputStream.use { input ->
                val buf = ByteArray(8192)
                while (out.size() < maxBytes) {
                    val read = input.read(buf, 0, minOf(buf.size, maxBytes - out.size()))
                    if (read <= 0) break
                    out.write(buf, 0, read)
                }
            }
            code to out.toByteArray()
        } catch (ce: CancellationException) {
            throw ce
        } catch (_: Exception) {
            null
        } finally {
            conn?.disconnect()
        }
    }

    suspend fun fetchIfMissing(context: Context, url: String, description: String = "") {
        val appCtx = context.applicationContext
        if (url.isBlank()) return
        if (NON_PDF_DESC_RE.containsMatchIn(description.trim())) return
        if (resolve(appCtx, url) != null) return
        val id = extractDriveId(url) ?: return
        if (attempted.contains(id) || !inFlight.add(id)) return

        var finished = false
        try {
            fetchSemaphore.withPermit {
                if (resolve(appCtx, url) != null) {
                    finished = true
                    return@withPermit
                }
                val detected = withContext(Dispatchers.IO) {
                    val dlUrl = "https://drive.usercontent.google.com/download?id=$id&export=download&confirm=t"
                    val headRes = fetchRangeBytes(dlUrl, "bytes=0-${HEAD_RANGE_BYTES - 1}", MAX_FALLBACK_BYTES)
                        ?: return@withContext null
                    val (headCode, headBytes) = headRes
                    val headPrefix = String(headBytes, 0, minOf(headBytes.size, 1024), Charsets.ISO_8859_1)
                    if (!headPrefix.contains("%PDF-")) return@withContext null

                    val (headCount, isExactRoot) = parsePagesFromPdfChunk(headBytes)
                    if (headCount != null && isExactRoot) {
                        return@withContext headCount
                    }
                    // If head didn't contain the root /Pages dict, inspect the last 128 KB (still tiny!)
                    if (headCode == 206) {
                        val tailRes = fetchRangeBytes(dlUrl, "bytes=-$TAIL_RANGE_BYTES", TAIL_RANGE_BYTES)
                        if (tailRes != null) {
                            val (tailCount, _) = parsePagesFromPdfChunk(tailRes.second)
                            if (tailCount != null) {
                                return@withContext maxOf(headCount ?: 0, tailCount)
                            }
                        }
                    }
                    if (headCode == 206) headCount else null
                }
                finished = true
                if (detected != null && detected > 0) {
                    save(appCtx, url, detected)
                }
            }
        } catch (ce: CancellationException) {
            throw ce
        } catch (_: Exception) {
            finished = true
        } finally {
            if (finished) attempted.add(id)
            inFlight.remove(id)
        }
    }

    fun formatLabel(count: Int?, description: String = ""): String {
        if (count != null && count > 0) return if (count == 1) "1 page" else "$count pages"
        return if (description.startsWith("PPTX", ignoreCase = true)) "PPTX" else "PDF"
    }

    fun formatCompactBadge(count: Int?, @Suppress("UNUSED_PARAMETER") platform: String = "Drive"): String {
        if (count != null && count > 0) return "${count}p"
        return "PDF"
    }
}
