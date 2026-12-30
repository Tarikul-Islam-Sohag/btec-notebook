package bd.edu.btec.notebook.ui.theme

import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.darkColorScheme
import androidx.compose.material3.lightColorScheme
import androidx.compose.runtime.Composable
import androidx.compose.ui.graphics.Color

object BtecColors {
    val BrandPurple = Color(0xFF2563EB)
    val BrandBlue = Color(0xFF1D4ED8)
    val RoyalBlue = Color(0xFF2563EB)
    val RoyalBlueDeep = Color(0xFF1D4ED8)
    val RoyalBlueBright = Color(0xFF60A5FA)
    val RoyalBlueContainer = Color(0xFFDBEAFE)
    val OnRoyalBlueContainer = Color(0xFF1E3A8A)

    // Quick Access pastel cards (unified blue palette)
    val CardLavender = Color(0xFFEFF6FF)
    val IconPurple = Color(0xFF2563EB)
    val CardSky = Color(0xFFEAF4FF)
    val IconBlue = Color(0xFF2563EB)
    val CardCream = Color(0xFFFFFCE8)
    val IconAmber = Color(0xFFD97706)
    val CardRose = Color(0xFFFFF0F3)
    val IconCoral = Color(0xFFE11D48)

    val Teal = Color(0xFF0D9488)
    val TealBright = Color(0xFF14B8A6)
    val TealContainer = Color(0xFFCCFBF1)
    val OnTealContainer = Color(0xFF134E4A)

    val Success = Color(0xFF15803D)
    val Error = Color(0xFFDC2626)
    val ErrorContainer = Color(0xFFFEE2E2)
    val OnErrorContainer = Color(0xFFB91C1C)

    // Light surfaces — Stitch v2 clean soft canvas
    val LightBg = Color(0xFFF8F9FC)
    val LightSurface = Color(0xFFFFFFFF)
    val LightSurfaceAlt = Color(0xFFF1F5F9)
    val LightOutline = Color(0xFFE2E8F0)
    val LightText = Color(0xFF1C1A24)
    val LightTextMuted = Color(0xFF64748B)

    // Dark surfaces — TRUE AMOLED Pure Black (zero blue tint!)
    val DarkBg = Color(0xFF000000)
    val DarkSurface = Color(0xFF000000)
    val DarkSurfaceAlt = Color(0xFF111111)
    val DarkSurfaceElevated = Color(0xFF181818)
    val DarkOutline = Color(0xFF262626)
    val DarkText = Color(0xFFFFFFFF)
    val DarkTextMuted = Color(0xFFA3A3A3)

    // Pastel department/note pairs (light mode)
    val PastelBlue = Color(0xFFEFF6FF)
    val OnPastelBlue = Color(0xFF1E40AF)
    val BorderPastelBlue = Color(0xFFBFDBFE)

    val PastelCoral = Color(0xFFFFF1F2)
    val OnPastelCoral = Color(0xFF9F1239)
    val BorderPastelCoral = Color(0xFFFECDD3)

    val PastelYellow = Color(0xFFFFFBEB)
    val OnPastelYellow = Color(0xFF92400E)
    val BorderPastelYellow = Color(0xFFFDE68A)

    val PastelMint = Color(0xFFF0FDFA)
    val OnPastelMint = Color(0xFF115E59)
    val BorderPastelMint = Color(0xFF99F6E4)

    val PastelLime = Color(0xFFF7FEE7)
    val OnPastelLime = Color(0xFF3F6212)
    val BorderPastelLime = Color(0xFFD9F99D)

    // AMOLED Pure-Black dark card pairs (neutral charcoal surface + crisp accent text/border)
    val DarkCardSurface = Color(0xFF111111)
    val DarkBlueAccent = Color(0xFF60A5FA)
    val DarkCoralAccent = Color(0xFFFB7185)
    val DarkAmberAccent = Color(0xFFFBBF24)
    val DarkMintAccent = Color(0xFF2DD4BF)
    val DarkLimeAccent = Color(0xFFA3E635)

    fun deptPastel(code: String, dark: Boolean): Pair<Color, Color> = when (code) {
        "AE" -> if (dark) DarkCardSurface to DarkBlueAccent else PastelBlue to OnPastelBlue
        "WPE" -> if (dark) DarkCardSurface to DarkCoralAccent else PastelCoral to OnPastelCoral
        "YE" -> if (dark) DarkCardSurface to DarkAmberAccent else PastelYellow to OnPastelYellow
        else -> if (dark) DarkCardSurface to DarkMintAccent else PastelMint to OnPastelMint
    }

    fun deptBorder(code: String, dark: Boolean): Color = when (code) {
        "AE" -> if (dark) Color(0xFF2563EB).copy(alpha = 0.4f) else BorderPastelBlue
        "WPE" -> if (dark) Color(0xFF4C1D2A) else BorderPastelCoral
        "YE" -> if (dark) Color(0xFF4A3410) else BorderPastelYellow
        else -> if (dark) Color(0xFF13403B) else BorderPastelMint
    }

    fun notePastel(index: Int, dark: Boolean): Triple<Color, Color, Color> {
        val list = if (dark) {
            listOf(
                Triple(DarkCardSurface, DarkBlueAccent, DarkOutline),
                Triple(DarkCardSurface, DarkMintAccent, DarkOutline),
                Triple(DarkCardSurface, DarkAmberAccent, DarkOutline),
                Triple(DarkCardSurface, DarkCoralAccent, DarkOutline),
                Triple(DarkCardSurface, DarkLimeAccent, DarkOutline),
            )
        } else {
            listOf(
                Triple(LightSurface, OnPastelBlue, LightOutline),
                Triple(LightSurface, OnPastelMint, LightOutline),
                Triple(LightSurface, OnPastelYellow, LightOutline),
                Triple(LightSurface, OnPastelCoral, LightOutline),
                Triple(LightSurface, OnPastelLime, LightOutline),
            )
        }
        return list[kotlin.math.abs(index) % list.size]
    }
}

private val LightColorScheme = lightColorScheme(
    primary = BtecColors.RoyalBlue,
    onPrimary = Color.White,
    primaryContainer = BtecColors.RoyalBlueContainer,
    onPrimaryContainer = BtecColors.OnRoyalBlueContainer,
    secondary = BtecColors.Teal,
    onSecondary = Color.White,
    secondaryContainer = BtecColors.TealContainer,
    onSecondaryContainer = BtecColors.OnTealContainer,
    background = BtecColors.LightBg,
    onBackground = BtecColors.LightText,
    surface = BtecColors.LightSurface,
    onSurface = BtecColors.LightText,
    surfaceVariant = BtecColors.LightSurfaceAlt,
    onSurfaceVariant = BtecColors.LightTextMuted,
    surfaceContainerLowest = BtecColors.LightSurface,
    surfaceContainerLow = BtecColors.LightBg,
    surfaceContainer = BtecColors.LightSurfaceAlt,
    surfaceContainerHigh = BtecColors.LightSurfaceAlt,
    surfaceContainerHighest = BtecColors.LightOutline,
    outline = BtecColors.LightOutline,
    outlineVariant = BtecColors.LightOutline,
    error = BtecColors.Error,
    errorContainer = BtecColors.ErrorContainer,
    onErrorContainer = BtecColors.OnErrorContainer,
)

private val DarkColorScheme = darkColorScheme(
    primary = BtecColors.RoyalBlueBright,
    onPrimary = Color(0xFF0B1120),
    primaryContainer = Color(0xFF1D4ED8),
    onPrimaryContainer = Color(0xFFDBEAFE),
    secondary = BtecColors.TealBright,
    onSecondary = Color.Black,
    secondaryContainer = Color(0xFF042F2E),
    onSecondaryContainer = Color(0xFF99F6E4),
    background = BtecColors.DarkBg,
    onBackground = BtecColors.DarkText,
    surface = BtecColors.DarkSurface,
    onSurface = BtecColors.DarkText,
    surfaceVariant = BtecColors.DarkSurfaceAlt,
    onSurfaceVariant = BtecColors.DarkTextMuted,
    surfaceContainerLowest = BtecColors.DarkBg,
    surfaceContainerLow = Color(0xFF0A0A0A),
    surfaceContainer = BtecColors.DarkSurfaceAlt,
    surfaceContainerHigh = BtecColors.DarkSurfaceElevated,
    surfaceContainerHighest = Color(0xFF202020),
    outline = BtecColors.DarkOutline,
    outlineVariant = BtecColors.DarkOutline,
    error = Color(0xFFF87171),
    errorContainer = Color(0xFF450A0A),
    onErrorContainer = Color(0xFFFECACA),
)

@Composable
fun BtecNotebookTheme(darkTheme: Boolean, content: @Composable () -> Unit) {
    MaterialTheme(
        colorScheme = if (darkTheme) DarkColorScheme else LightColorScheme,
        content = content,
    )
}
