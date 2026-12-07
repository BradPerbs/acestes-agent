using System;
using System.Collections.Generic;
using System.Drawing;
using System.Drawing.Drawing2D;
using System.Drawing.Imaging;
using System.Globalization;
using System.Windows.Forms;

/// <summary>
/// Native Win32 idle overlay for Acestes Buddy.
///
/// Renders the resting notch pill and the spring-following cursor mark using
/// two tiny click-through layered windows instead of keeping a full-monitor
/// transparent Chromium BrowserWindow alive while Buddy is idle.
/// </summary>
class BuddyIdleOverlay
{
    readonly Layer notchLayer = new Layer();
    readonly Layer markLayer = new Layer();
    readonly Action<string> onWake;
    readonly System.Windows.Forms.Timer timer = new System.Windows.Forms.Timer();

    bool active;
    bool showNotch;
    Rectangle notchHit = Rectangle.Empty;
    bool wakeSentForHover;
    int lastWakeTick;

    // Mark appearance
    string markShape = "arrow";
    Color markFrom = Color.FromArgb(0xA7, 0x8B, 0xFA);
    Color markTo = Color.FromArgb(0xA7, 0x8B, 0xFA);
    Color markGlow = Color.FromArgb(0x8B, 0x5C, 0xF6);
    Color markDeep = Color.FromArgb(0x7C, 0x3A, 0xED);
    string markGlowKind = "soft";
    double markScale = 1.0;

    // Rendered mark geometry (physical pixels)
    double renderedDpiScale = 0;
    int markPadPx;
    int markSizePx;

    // Spring state (physical pixels, top-left of mark glyph excluding glow padding)
    bool hasPos;
    double curX;
    double curY;
    double vx;
    double vy;
    int lastCursorX = int.MinValue;
    int lastCursorY = int.MinValue;
    int lastDrawX = int.MinValue;
    int lastDrawY = int.MinValue;
    long lastTickMs;

    const int ActiveIntervalMs = 16;
    const int IdleIntervalMs = 50;
    const double Pull = 0.24;
    const double Keep = 0.58;

    public BuddyIdleOverlay(Action<string> wakeCallback)
    {
        onWake = wakeCallback;
        timer.Interval = ActiveIntervalMs;
        timer.Tick += delegate { Step(); };
    }

    public void Configure(Dictionary<string, object> request)
    {
        bool on = ReadBool(request, "on");
        if (!on)
        {
            Hide();
            return;
        }

        showNotch = ReadBool(request, "notch");
        notchHit = Rectangle.Empty;
        wakeSentForHover = false;

        var notch = ReadDict(request, "notchRect");
        if (showNotch && notch != null)
        {
            int nx = ReadInt(notch, "x");
            int ny = ReadInt(notch, "y");
            int nw = Math.Max(1, ReadInt(notch, "w"));
            int nh = Math.Max(1, ReadInt(notch, "h"));
            string dock = ReadStr(notch, "dock", "top");
            double scale = Math.Max(0.5, ReadDouble(notch, "scale", 1.0));

            int hitL = ReadInt(notch, "hitLeft", nx);
            int hitT = ReadInt(notch, "hitTop", ny);
            int hitR = ReadInt(notch, "hitRight", nx + nw);
            int hitB = ReadInt(notch, "hitBottom", ny + nh);
            notchHit = Rectangle.FromLTRB(hitL, hitT, hitR, hitB);

            using (var bmp = RenderNotch(nw, nh, dock, scale))
            {
                notchLayer.Show(bmp, nx, ny, 255);
            }
        }
        else
        {
            notchLayer.Hide();
        }

        var mark = ReadDict(request, "mark");
        if (mark != null)
        {
            markShape = ReadStr(mark, "shape", "arrow");
            markFrom = ParseHex(ReadStr(mark, "from", "#a78bfa"), markFrom);
            markTo = ParseHex(ReadStr(mark, "to", "#a78bfa"), markTo);
            markGlow = ParseHex(ReadStr(mark, "glow", "#8b5cf6"), markGlow);
            markDeep = ParseHex(ReadStr(mark, "deep", "#7c3aed"), markDeep);
            markGlowKind = ReadStr(mark, "glowKind", "soft");
            markScale = Math.Max(0.5, Math.Min(2.5, ReadDouble(mark, "scale", 1.0)));
        }

        renderedDpiScale = 0;
        active = true;
        lastTickMs = Environment.TickCount;

        Native.POINT pt;
        if (Native.GetCursorPos(out pt))
        {
            double dpi = DpiScaleAt(pt);
            EnsureMarkBitmap(dpi);
            double offX = 18.0 * dpi;
            double offY = 20.0 * dpi;
            if (!hasPos)
            {
                curX = pt.X + offX;
                curY = pt.Y + offY;
                vx = 0;
                vy = 0;
                hasPos = true;
            }
            lastCursorX = pt.X;
            lastCursorY = pt.Y;
            PlaceMark((int)Math.Round(curX) - markPadPx, (int)Math.Round(curY) - markPadPx, true);
        }

        timer.Interval = ActiveIntervalMs;
        if (!timer.Enabled) timer.Start();
    }

    public void Hide()
    {
        active = false;
        hasPos = false;
        wakeSentForHover = false;
        timer.Stop();
        notchLayer.Hide();
        markLayer.Hide();
    }

    void Step()
    {
        if (!active) return;

        Native.POINT pt;
        if (!Native.GetCursorPos(out pt)) return;

        // Wake the full Electron overlay the instant the cursor approaches the notch,
        // well ahead of the 450ms peek delay.
        if (showNotch && !notchHit.IsEmpty)
        {
            bool inside = notchHit.Contains(pt.X, pt.Y);
            if (inside && !wakeSentForHover)
            {
                int nowTick = Environment.TickCount;
                if (unchecked(nowTick - lastWakeTick) > 800)
                {
                    wakeSentForHover = true;
                    lastWakeTick = nowTick;
                    if (onWake != null) onWake("notch-hover");
                }
            }
            else if (!inside)
            {
                wakeSentForHover = false;
            }
        }

        double dpi = DpiScaleAt(pt);
        if (Math.Abs(dpi - renderedDpiScale) > 0.05) EnsureMarkBitmap(dpi);

        double goalX = pt.X + 18.0 * dpi;
        double goalY = pt.Y + 20.0 * dpi;

        bool cursorMoved = pt.X != lastCursorX || pt.Y != lastCursorY;
        lastCursorX = pt.X;
        lastCursorY = pt.Y;

        long nowMs = Environment.TickCount;
        double elapsedMs = Math.Max(4.0, Math.Min(48.0, unchecked(nowMs - lastTickMs)));
        lastTickMs = nowMs;

        if (!hasPos)
        {
            curX = goalX;
            curY = goalY;
            vx = 0;
            vy = 0;
            hasPos = true;
        }

        double dt = Math.Min(3.0, Math.Max(0.1, elapsedMs / 16.67));
        double ax = (goalX - curX) * Pull;
        double ay = (goalY - curY) * Pull;
        double keep = Math.Pow(Keep, dt);
        vx = (vx + ax * dt) * keep;
        vy = (vy + ay * dt) * keep;
        curX += vx * dt;
        curY += vy * dt;

        bool moving = cursorMoved
            || Math.Abs(goalX - curX) > 0.25
            || Math.Abs(goalY - curY) > 0.25
            || Math.Abs(vx) > 0.08
            || Math.Abs(vy) > 0.08;

        if (!moving)
        {
            curX = goalX;
            curY = goalY;
            vx = 0;
            vy = 0;
        }

        int drawX = (int)Math.Round(curX) - markPadPx;
        int drawY = (int)Math.Round(curY) - markPadPx;
        if (drawX != lastDrawX || drawY != lastDrawY)
        {
            PlaceMark(drawX, drawY, false);
        }

        int targetInterval = moving ? ActiveIntervalMs : IdleIntervalMs;
        if (timer.Interval != targetInterval) timer.Interval = targetInterval;
    }

    void PlaceMark(int x, int y, bool forceShow)
    {
        lastDrawX = x;
        lastDrawY = y;
        if (forceShow || !markLayer.Visible)
        {
            markLayer.Move(x, y, true);
        }
        else
        {
            markLayer.Move(x, y, false);
        }
    }

    void EnsureMarkBitmap(double dpiScale)
    {
        renderedDpiScale = dpiScale;
        double totalScale = dpiScale * markScale;
        markSizePx = Math.Max(14, (int)Math.Round(22.0 * totalScale));
        markPadPx = markGlowKind == "none"
            ? Math.Max(4, (int)Math.Round(4.0 * totalScale))
            : Math.Max(12, (int)Math.Round((markGlowKind == "neon" ? 18.0 : 12.0) * totalScale));

        int dim = markSizePx + markPadPx * 2;
        using (var bmp = RenderMark(dim, markPadPx, markSizePx))
        {
            int x = hasPos ? (int)Math.Round(curX) - markPadPx : -400;
            int y = hasPos ? (int)Math.Round(curY) - markPadPx : -400;
            markLayer.Show(bmp, x, y, 255);
            lastDrawX = x;
            lastDrawY = y;
        }
    }

    Bitmap RenderNotch(int w, int h, string dock, double scale)
    {
        var bmp = new Bitmap(w, h, PixelFormat.Format32bppPArgb);
        using (var g = Graphics.FromImage(bmp))
        {
            g.SmoothingMode = SmoothingMode.AntiAlias;
            g.PixelOffsetMode = PixelOffsetMode.HighQuality;
            g.Clear(Color.Transparent);

            float s = (float)scale;
            float ear = (dock == "top" || dock == "left" || dock == "right") ? 8f * s : 0f;
            float r = Math.Min(11f * s, Math.Min(w, h) * 0.5f);

            using (var path = new GraphicsPath())
            {
                if (dock == "top")
                {
                    float bodyL = ear;
                    float bodyR = w - ear;
                    float bodyW = Math.Max(4f, bodyR - bodyL);
                    float d = Math.Min(r * 2f, Math.Min(bodyW, h * 2f));
                    // Main rounded-bottom pill
                    path.AddLine(bodyL, 0, bodyR, 0);
                    path.AddLine(bodyR, 0, bodyR, Math.Max(0, h - d * 0.5f));
                    path.AddArc(bodyR - d, h - d, d, d, 0, 90);
                    path.AddArc(bodyL, h - d, d, d, 90, 90);
                    path.CloseFigure();
                    // Left & right concave shoulder ears
                    if (ear > 1f)
                    {
                        float e = Math.Min(ear, h);
                        using (var leftEar = new GraphicsPath())
                        {
                            leftEar.AddLine(bodyL - e, 0, bodyL, 0);
                            leftEar.AddLine(bodyL, 0, bodyL, e);
                            leftEar.AddArc(bodyL - e * 2f, 0, e * 2f, e * 2f, 0, -90);
                            leftEar.CloseFigure();
                            g.FillPath(Brushes.Black, leftEar);
                        }
                        using (var rightEar = new GraphicsPath())
                        {
                            rightEar.AddLine(bodyR, 0, bodyR + e, 0);
                            rightEar.AddArc(bodyR, 0, e * 2f, e * 2f, 270, -90);
                            rightEar.AddLine(bodyR, e, bodyR, 0);
                            rightEar.CloseFigure();
                            g.FillPath(Brushes.Black, rightEar);
                        }
                    }
                    g.FillPath(Brushes.Black, path);
                }
                else if (dock == "left")
                {
                    float bodyT = ear;
                    float bodyB = h - ear;
                    float d = Math.Min(r * 2f, Math.Min(w * 2f, Math.Max(4f, bodyB - bodyT)));
                    path.AddLine(0, bodyT, Math.Max(0, w - d * 0.5f), bodyT);
                    path.AddArc(w - d, bodyT, d, d, 270, 90);
                    path.AddArc(w - d, bodyB - d, d, d, 0, 90);
                    path.AddLine(0, bodyB, 0, bodyT);
                    path.CloseFigure();
                    g.FillPath(Brushes.Black, path);
                }
                else if (dock == "right")
                {
                    float bodyT = ear;
                    float bodyB = h - ear;
                    float d = Math.Min(r * 2f, Math.Min(w * 2f, Math.Max(4f, bodyB - bodyT)));
                    path.AddLine(w, bodyT, w, bodyB);
                    path.AddLine(w, bodyB, d * 0.5f, bodyB);
                    path.AddArc(0, bodyB - d, d, d, 90, 90);
                    path.AddArc(0, bodyT, d, d, 180, 90);
                    path.CloseFigure();
                    g.FillPath(Brushes.Black, path);
                }
                else
                {
                    float d = Math.Min(h, w);
                    path.AddArc(0, 0, d, d, 90, 180);
                    path.AddArc(w - d, 0, d, d, 270, 180);
                    path.CloseFigure();
                    g.FillPath(Brushes.Black, path);
                }
            }

            // Centered violet resting dot with soft glow halo
            float cx = w * 0.5f;
            float cy = h * 0.5f;
            float glowR = 5.5f * s;
            using (var haloPath = new GraphicsPath())
            {
                haloPath.AddEllipse(cx - glowR, cy - glowR, glowR * 2f, glowR * 2f);
                using (var halo = new PathGradientBrush(haloPath))
                {
                    halo.CenterColor = Color.FromArgb(190, 139, 92, 246);
                    halo.SurroundColors = new[] { Color.FromArgb(0, 139, 92, 246) };
                    g.FillEllipse(halo, cx - glowR, cy - glowR, glowR * 2f, glowR * 2f);
                }
            }
            float dotR = 2.0f * s;
            using (var dotBrush = new SolidBrush(Color.FromArgb(255, 167, 139, 250)))
            {
                g.FillEllipse(dotBrush, cx - dotR, cy - dotR, dotR * 2f, dotR * 2f);
            }
        }
        return bmp;
    }

    Bitmap RenderMark(int dim, int pad, int size)
    {
        var bmp = new Bitmap(dim, dim, PixelFormat.Format32bppPArgb);
        using (var g = Graphics.FromImage(bmp))
        {
            g.SmoothingMode = SmoothingMode.AntiAlias;
            g.PixelOffsetMode = PixelOffsetMode.HighQuality;
            g.Clear(Color.Transparent);

            float cx = dim * 0.5f;
            float cy = dim * 0.5f;

            // Soft/neon glow behind the mark
            if (markGlowKind != "none")
            {
                float glowR = size * (markGlowKind == "neon" ? 0.95f : 0.72f);
                using (var haloPath = new GraphicsPath())
                {
                    haloPath.AddEllipse(cx - glowR, cy - glowR, glowR * 2f, glowR * 2f);
                    using (var halo = new PathGradientBrush(haloPath))
                    {
                        int alpha = markGlowKind == "neon" ? 200 : 125;
                        halo.CenterColor = Color.FromArgb(alpha, markGlow);
                        halo.SurroundColors = new[] { Color.FromArgb(0, markGlow) };
                        g.FillEllipse(halo, cx - glowR, cy - glowR, glowR * 2f, glowR * 2f);
                    }
                }
            }

            // Transform into normalized 0..20 or 0..24 SVG viewBox coordinates
            bool box20 = markShape == "arrow" || markShape == "pointer";
            float vb = box20 ? 20f : 24f;
            float scale = size / vb;

            g.TranslateTransform(cx, cy);
            if (markShape == "arrow" || markShape == "plane")
            {
                g.RotateTransform(-35f);
            }
            g.ScaleTransform(scale, scale);
            g.TranslateTransform(-vb * 0.5f, -vb * 0.5f);

            using (var fill = new LinearGradientBrush(new PointF(0, 0), new PointF(vb, vb), markFrom, markTo))
            {
                switch (markShape)
                {
                    case "pointer":
                        DrawPolygon(g, fill, new[] {
                            new PointF(4f, 1.8f), new PointF(4f, 16.6f), new PointF(7.7f, 13.2f),
                            new PointF(10.3f, 18.6f), new PointF(12.9f, 17.4f), new PointF(10.4f, 12.1f),
                            new PointF(15.4f, 12.1f)
                        }, Color.FromArgb(230, 255, 255, 255), 1.1f);
                        break;

                    case "plane":
                        DrawPolygon(g, fill, new[] { new PointF(12f, 1.5f), new PointF(3f, 20.5f), new PointF(12f, 16f) }, Color.Transparent, 0f);
                        DrawPolygon(g, fill, new[] { new PointF(12f, 1.5f), new PointF(21f, 20.5f), new PointF(12f, 16f) }, Color.Transparent, 0f);
                        using (var shade = new SolidBrush(Color.FromArgb(72, 0, 0, 0)))
                            DrawPolygon(g, shade, new[] { new PointF(12f, 1.5f), new PointF(21f, 20.5f), new PointF(12f, 16f) }, Color.Transparent, 0f);
                        using (var keel = new SolidBrush(markDeep))
                            DrawPolygon(g, keel, new[] { new PointF(12f, 16f), new PointF(12f, 22.5f), new PointF(14.6f, 18.4f) }, Color.Transparent, 0f);
                        break;

                    case "orb":
                        using (var orbPath = new GraphicsPath())
                        {
                            orbPath.AddEllipse(5.4f, 5.4f, 13.2f, 13.2f);
                            using (var core = new PathGradientBrush(orbPath))
                            {
                                core.CenterPoint = new PointF(10.2f, 9.6f);
                                core.CenterColor = Color.White;
                                core.SurroundColors = new[] { markTo };
                                g.FillEllipse(core, 5.4f, 5.4f, 13.2f, 13.2f);
                            }
                        }
                        break;

                    case "star":
                        DrawPolygon(g, fill, new[] {
                            new PointF(12f, 1.8f), new PointF(14.9f, 8.5f), new PointF(22.1f, 9.2f),
                            new PointF(16.7f, 14f), new PointF(18.3f, 21.1f), new PointF(12f, 17.4f),
                            new PointF(5.7f, 21.1f), new PointF(7.3f, 14f), new PointF(1.9f, 9.2f),
                            new PointF(9.1f, 8.5f)
                        }, Color.FromArgb(140, 255, 255, 255), 0.7f);
                        break;

                    case "heart":
                        using (var hp = new GraphicsPath())
                        {
                            hp.AddBezier(12f, 21f, 12f, 21f, 3f, 15.2f, 3f, 8.9f);
                            hp.AddBezier(3f, 8.9f, 3f, 5.9f, 5.3f, 3.6f, 8.1f, 3.6f);
                            hp.AddBezier(8.1f, 3.6f, 9.8f, 3.6f, 11.2f, 4.5f, 12f, 5.8f);
                            hp.AddBezier(12f, 5.8f, 12.8f, 4.5f, 14.2f, 3.6f, 15.9f, 3.6f);
                            hp.AddBezier(15.9f, 3.6f, 18.7f, 3.6f, 21f, 5.9f, 21f, 8.9f);
                            hp.AddBezier(21f, 8.9f, 21f, 15.2f, 12f, 21f, 12f, 21f);
                            hp.CloseFigure();
                            g.FillPath(fill, hp);
                        }
                        break;

                    case "crystal":
                        DrawPolygon(g, fill, new[] {
                            new PointF(7f, 3f), new PointF(17f, 3f), new PointF(21.5f, 9f),
                            new PointF(12f, 22f), new PointF(2.5f, 9f)
                        }, Color.FromArgb(130, 255, 255, 255), 0.6f);
                        using (var facet = new SolidBrush(Color.FromArgb(90, 255, 255, 255)))
                            DrawPolygon(g, facet, new[] { new PointF(7f, 3f), new PointF(12f, 9f), new PointF(17f, 3f) }, Color.Transparent, 0f);
                        break;

                    case "arrow":
                    default:
                        DrawPolygon(g, fill, new[] {
                            new PointF(10f, 1.4f), new PointF(16f, 18f), new PointF(10f, 14f), new PointF(4f, 18f)
                        }, markFrom, 1.4f);
                        break;
                }
            }
        }
        return bmp;
    }

    static void DrawPolygon(Graphics g, Brush fill, PointF[] pts, Color stroke, float strokeWidth)
    {
        using (var path = new GraphicsPath())
        {
            path.AddPolygon(pts);
            g.FillPath(fill, path);
            if (strokeWidth > 0f && stroke.A > 0)
            {
                using (var pen = new Pen(stroke, strokeWidth))
                {
                    pen.LineJoin = LineJoin.Round;
                    g.DrawPath(pen, path);
                }
            }
        }
    }

    static double DpiScaleAt(Native.POINT pt)
    {
        try
        {
            IntPtr mon = Native.MonitorFromPoint(pt, 2);
            uint dx, dy;
            if (mon != IntPtr.Zero && Native.GetDpiForMonitor(mon, 0, out dx, out dy) == 0 && dx >= 72)
            {
                return dx / 96.0;
            }
        }
        catch { }
        return 1.0;
    }

    static Color ParseHex(string hex, Color fallback)
    {
        if (string.IsNullOrEmpty(hex)) return fallback;
        string s = hex.Trim();
        if (s.StartsWith("#")) s = s.Substring(1);
        int rgb;
        if (s.Length == 6 && int.TryParse(s, NumberStyles.HexNumber, CultureInfo.InvariantCulture, out rgb))
        {
            return Color.FromArgb(255, (rgb >> 16) & 0xFF, (rgb >> 8) & 0xFF, rgb & 0xFF);
        }
        return fallback;
    }

    static bool ReadBool(Dictionary<string, object> d, string key)
    {
        object v;
        if (d == null || !d.TryGetValue(key, out v) || v == null) return false;
        if (v is bool) return (bool)v;
        bool parsed;
        return bool.TryParse(v.ToString(), out parsed) && parsed;
    }

    static int ReadInt(Dictionary<string, object> d, string key, int fallback = 0)
    {
        object v;
        if (d == null || !d.TryGetValue(key, out v) || v == null) return fallback;
        try { return Convert.ToInt32(v, CultureInfo.InvariantCulture); } catch { return fallback; }
    }

    static double ReadDouble(Dictionary<string, object> d, string key, double fallback = 0)
    {
        object v;
        if (d == null || !d.TryGetValue(key, out v) || v == null) return fallback;
        try { return Convert.ToDouble(v, CultureInfo.InvariantCulture); } catch { return fallback; }
    }

    static string ReadStr(Dictionary<string, object> d, string key, string fallback = "")
    {
        object v;
        if (d == null || !d.TryGetValue(key, out v) || v == null) return fallback;
        return v.ToString();
    }

    static Dictionary<string, object> ReadDict(Dictionary<string, object> d, string key)
    {
        object v;
        if (d == null || !d.TryGetValue(key, out v)) return null;
        return v as Dictionary<string, object>;
    }
}
