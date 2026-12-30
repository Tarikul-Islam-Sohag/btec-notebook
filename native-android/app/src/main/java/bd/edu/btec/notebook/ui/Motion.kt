package bd.edu.btec.notebook.ui

import androidx.compose.animation.EnterTransition
import androidx.compose.animation.ExitTransition
import androidx.compose.animation.core.CubicBezierEasing
import androidx.compose.animation.core.FiniteAnimationSpec
import androidx.compose.animation.core.Spring
import androidx.compose.animation.core.spring
import androidx.compose.animation.core.tween
import androidx.compose.animation.fadeIn
import androidx.compose.animation.fadeOut
import androidx.compose.animation.scaleIn
import androidx.compose.animation.slideInVertically
import androidx.compose.animation.slideOutVertically
import androidx.compose.foundation.interaction.MutableInteractionSource
import androidx.compose.foundation.interaction.collectIsPressedAsState
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.composed
import androidx.compose.ui.graphics.graphicsLayer
import androidx.compose.ui.unit.IntOffset
import androidx.compose.animation.core.animateFloatAsState

/**
 * Shared lightweight motion system for BTEC NOTEBOOK.
 * Rules: only animate alpha / translation / scale via graphicsLayer (no layout thrash),
 * keep durations 120–260ms, never animate inside LazyColumn item size.
 */
object BtecMotion {
    val Emphasized = CubicBezierEasing(0.22f, 1f, 0.36f, 1f)
    const val SHORT = 140
    const val MEDIUM = 220
    const val LONG = 260

    fun <T> fast(): FiniteAnimationSpec<T> = tween(SHORT, easing = Emphasized)
    fun <T> medium(): FiniteAnimationSpec<T> = tween(MEDIUM, easing = Emphasized)

    /** Screen / tab content enter: subtle fade + 12dp-ish rise. */
    val screenEnter: EnterTransition =
        fadeIn(tween(MEDIUM, easing = Emphasized)) +
            slideInVertically(tween(MEDIUM, easing = Emphasized)) { it / 40 }
    val screenExit: ExitTransition = fadeOut(tween(SHORT))

    /** Small popups / chips / banners. */
    val popEnter: EnterTransition =
        fadeIn(tween(SHORT)) + scaleIn(tween(MEDIUM, easing = Emphasized), initialScale = 0.94f)
    val popExit: ExitTransition = fadeOut(tween(SHORT))

    /** Banners sliding from top. */
    val bannerEnter: EnterTransition =
        fadeIn(tween(SHORT)) + slideInVertically(tween(MEDIUM, easing = Emphasized)) { -it / 3 }
    val bannerExit: ExitTransition =
        fadeOut(tween(SHORT)) + slideOutVertically(tween(SHORT)) { -it / 3 }

    val pressSpring = spring<Float>(dampingRatio = Spring.DampingRatioMediumBouncy, stiffness = Spring.StiffnessMediumLow)
    val offsetSpring = spring<IntOffset>(stiffness = Spring.StiffnessMediumLow)
}

/**
 * Tactile press-scale feedback. Pass the same [interactionSource] used by clickable().
 * Uses graphicsLayer so it never triggers re-layout.
 */
fun Modifier.pressScale(interactionSource: MutableInteractionSource, pressedScale: Float = 0.97f): Modifier = composed {
    val pressed by interactionSource.collectIsPressedAsState()
    val scale by animateFloatAsState(
        targetValue = if (pressed) pressedScale else 1f,
        animationSpec = BtecMotion.pressSpring,
        label = "pressScale",
    )
    graphicsLayer {
        scaleX = scale
        scaleY = scale
    }
}

@Composable
fun rememberBtecInteraction(): MutableInteractionSource =
    androidx.compose.runtime.remember { MutableInteractionSource() }
