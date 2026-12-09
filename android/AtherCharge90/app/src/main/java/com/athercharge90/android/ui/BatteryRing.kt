package com.athercharge90.android.ui

import androidx.compose.animation.core.animateFloatAsState
import androidx.compose.animation.core.tween
import androidx.compose.foundation.Canvas
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.size
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.BatteryFull
import androidx.compose.material.icons.filled.Bolt
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.StrokeCap
import androidx.compose.ui.graphics.drawscope.Stroke
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import kotlin.math.cos
import kotlin.math.sin

@Composable
fun BatteryRing(
    percentage: Int,
    targetPercent: Int,
    isCharging: Boolean,
    isStale: Boolean,
    modifier: Modifier = Modifier,
) {
    val clamped = percentage.coerceIn(0, 100) / 100f
    val animatedProgress by animateFloatAsState(
        targetValue = clamped,
        animationSpec = tween(durationMillis = 650),
        label = "battery_progress",
    )
    val ringColor = when {
        isStale -> Color(0xFFF59E0B)
        isCharging -> Color(0xFF16E07A)
        percentage <= 20 -> Color(0xFFEF4444)
        else -> Color(0xFF00B050)
    }
    val trackColor = MaterialTheme.colorScheme.onSurface.copy(alpha = 0.1f)
    val markerColor = MaterialTheme.colorScheme.onSurface

    Box(modifier = modifier.size(220.dp), contentAlignment = Alignment.Center) {
        Canvas(modifier = Modifier.size(220.dp)) {
            val stroke = 20.dp.toPx()
            drawArc(
                color = trackColor,
                startAngle = -90f,
                sweepAngle = 360f,
                useCenter = false,
                style = Stroke(width = stroke, cap = StrokeCap.Round),
            )
            drawArc(
                color = ringColor,
                startAngle = -90f,
                sweepAngle = 360f * animatedProgress,
                useCenter = false,
                style = Stroke(width = stroke, cap = StrokeCap.Round),
            )
            val rad = Math.toRadians((targetPercent.coerceIn(0, 100) * 3.6 - 90.0))
            val radius = size.minDimension / 2f
            val cx = center.x + (cos(rad) * radius).toFloat()
            val cy = center.y + (sin(rad) * radius).toFloat()
            drawCircle(color = markerColor, radius = 6.dp.toPx(), center = Offset(cx, cy))
        }

        Column(horizontalAlignment = Alignment.CenterHorizontally) {
            Icon(
                imageVector = if (isCharging) Icons.Default.Bolt else Icons.Default.BatteryFull,
                contentDescription = null,
                tint = if (isCharging) Color(0xFFFACC15) else MaterialTheme.colorScheme.onSurfaceVariant,
            )
            Text(
                text = "$percentage%",
                fontSize = 44.sp,
                fontWeight = FontWeight.Bold,
            )
            Text(
                text = "Target $targetPercent%",
                style = MaterialTheme.typography.bodySmall,
                color = MaterialTheme.colorScheme.onSurfaceVariant,
            )
        }
    }
}
