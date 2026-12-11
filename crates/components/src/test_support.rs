//! Shared setup for component UI tests.
//!
//! Keeping this setup in the component crate lets both unit tests and the
//! public-API showcase snapshots render with the same deterministic theme and
//! image loaders.

use std::fmt::{Display, Write as _};
use std::io;
use std::path::{Path, PathBuf};

use egui::accesskit::{Action, Role};
use egui::{Pos2, Rect, Vec2};
use egui_kittest::kittest::NodeT;
use egui_kittest::{Harness, Node, SnapshotError, SnapshotOptions};

/// The deterministic viewport used by all egui tests and snapshots.
pub const EGUI_TEST_SIZE: Vec2 = Vec2::new(1536.0, 1024.0);

/// The size of every Harbour board (`docs/design-oracles/harbour`), in points.
pub const BOARD_SIZE: Vec2 = EGUI_TEST_SIZE;

/// The project-wide per-pixel color tolerance for UI screenshots.
///
/// This accepts the measured WGPU anti-aliasing variance at transformed shadow edges while still
/// allowing no pixels to exceed the threshold.
pub const DEFAULT_PIXEL_THRESHOLD: f32 = 2.1;

/// One step of a mouse wheel scrolling by `delta` points (negative `y`
/// scrolls down, negative `x` right).
pub fn wheel(delta: Vec2) -> egui::Event {
    wheel_in_phase(delta, egui::TouchPhase::Move)
}

/// [`wheel`] in `phase`: `Start` begins a gesture, as a touchpad does.
pub fn wheel_in_phase(delta: Vec2, phase: egui::TouchPhase) -> egui::Event {
    egui::Event::MouseWheel {
        unit: egui::MouseWheelUnit::Point,
        delta,
        phase,
        source: egui::MouseWheelSource::Wheel,
        modifiers: egui::Modifiers::NONE,
    }
}

/// A harness builder for component tests and snapshots: [`EGUI_TEST_SIZE`]
/// unless the test sets another size, with the Harbour theme, fonts and image
/// loaders in its context before the harness runs its first frame.
/// egui_kittest panics on a glyph no installed font can draw, and egui's own
/// fonts cannot draw the design's symbols or the placeholder of an icon that
/// has no loader yet.
pub fn harness_builder<State>() -> egui_kittest::HarnessBuilder<State> {
    Harness::builder()
        .with_size(EGUI_TEST_SIZE)
        .with_context_setup(prepare_context)
}

fn prepare_context(ctx: &egui::Context) {
    crate::design::theme::configure_default(ctx);
    egui_extras::install_image_loaders(ctx);
    ctx.add_plugin(SteadyTextCursor);
}

/// Keeps text cursors from blinking, so whether a snapshot shows the caret
/// does not depend on how many frames the harness happened to run. Applied at
/// the start of every pass because applying a theme resets egui's visuals.
struct SteadyTextCursor;

impl egui::Plugin for SteadyTextCursor {
    fn debug_name(&self) -> &'static str {
        "components::test_support::SteadyTextCursor"
    }

    fn on_begin_pass(&mut self, ui: &mut egui::Ui) {
        if ui.visuals().text_cursor.blink {
            ui.ctx()
                .all_styles_mut(|style| style.visuals.text_cursor.blink = false);
            ui.set_style(ui.ctx().global_style());
        }
    }
}

/// A theme in which every role and every component override has its own
/// colour.
///
/// Harbour Dark points many roles at the same palette entry (`accent-fill`,
/// `code-caret` and `syntax-key` are all coral-400), so a test that checks a
/// painted colour against the built-in theme cannot tell those roles apart.
/// Install this with [`crate::design::theme::switch`] in tests that assert
/// which role a widget paints with.
pub fn distinct_role_theme() -> std::sync::Arc<crate::design::theme::Theme> {
    use crate::design::palette::distinct;
    use crate::design::theme::{Role, Theme};
    std::sync::Arc::new(Theme::from_colors(
        |role| distinct(role.index()),
        |component| distinct(Role::COUNT + component.index()),
    ))
}

/// Install [`distinct_role_theme`] in `ctx`.
pub fn install_distinct_role_theme(ctx: &egui::Context) {
    crate::design::theme::switch(ctx, distinct_role_theme());
}

/// Options controlling accessibility-tree text snapshots.
#[derive(Clone, Debug)]
pub struct AccessibilityTreeOptions {
    /// Include unlabeled generic containers so the output preserves the complete AccessKit tree.
    pub include_structural_nodes: bool,
    /// Reject overlapping, unrelated visible nodes in the same egui layer.
    pub check_illegal_overlaps: bool,
    /// Directory containing the committed text fixtures and diagnostic dumps.
    pub output_path: PathBuf,
}

impl Default for AccessibilityTreeOptions {
    fn default() -> Self {
        Self {
            include_structural_nodes: true,
            check_illegal_overlaps: true,
            output_path: PathBuf::from("tests/snapshots"),
        }
    }
}

impl AccessibilityTreeOptions {
    /// Create options using the project's normal snapshot directory.
    pub fn new() -> Self {
        Self::default()
    }

    /// Include or omit unlabeled `GenericContainer` nodes.
    pub fn include_structural_nodes(mut self, include_structural_nodes: bool) -> Self {
        self.include_structural_nodes = include_structural_nodes;
        self
    }

    /// Enable or disable automatic same-layer collision detection.
    ///
    /// Disabling this should be reserved for tests that intentionally construct overlapping
    /// content in a single egui layer.
    pub fn check_illegal_overlaps(mut self, check_illegal_overlaps: bool) -> Self {
        self.check_illegal_overlaps = check_illegal_overlaps;
        self
    }

    /// Write fixtures and dumps under a custom directory.
    pub fn output_path(mut self, output_path: impl Into<PathBuf>) -> Self {
        self.output_path = output_path.into();
        self
    }
}

/// Options for a complete UI snapshot: rendered pixels plus the AccessKit tree.
#[derive(Clone, Debug)]
pub struct HarnessSnapshotOptions {
    name: String,
    pixel: SnapshotOptions,
    accessibility: AccessibilityTreeOptions,
}

impl HarnessSnapshotOptions {
    /// Create a snapshot using the project-wide pixel tolerance.
    pub fn new(name: impl Into<String>) -> Self {
        Self {
            name: name.into(),
            pixel: SnapshotOptions::new().threshold(DEFAULT_PIXEL_THRESHOLD),
            accessibility: AccessibilityTreeOptions::default(),
        }
    }

    /// Create a snapshot using egui_kittest's strict default tolerance.
    pub fn strict(name: impl Into<String>) -> Self {
        Self {
            name: name.into(),
            pixel: SnapshotOptions::new(),
            accessibility: AccessibilityTreeOptions::default(),
        }
    }

    /// Create a strict snapshot that permits one pixel above its color threshold.
    pub fn one_pixel(name: impl Into<String>) -> Self {
        Self::strict(name).max_failed_pixels(1)
    }

    /// Override the per-pixel color tolerance.
    pub fn threshold(mut self, threshold: f32) -> Self {
        self.pixel.threshold = threshold;
        self
    }

    /// Override the maximum number of pixels that may exceed the color tolerance.
    pub fn max_failed_pixels(mut self, max_failed_pixels: usize) -> Self {
        self.pixel.max_failed_pixels = max_failed_pixels;
        self
    }

    /// Write both image and accessibility fixtures under a custom directory.
    pub fn output_path(mut self, output_path: impl Into<PathBuf>) -> Self {
        let output_path = output_path.into();
        self.pixel.output_path = output_path.clone();
        self.accessibility.output_path = output_path;
        self
    }

    /// Include or omit unlabeled structural nodes from the accessibility fixture.
    pub fn include_structural_nodes(mut self, include_structural_nodes: bool) -> Self {
        self.accessibility.include_structural_nodes = include_structural_nodes;
        self
    }

    /// Enable or disable automatic same-layer collision detection.
    pub fn check_illegal_overlaps(mut self, check_illegal_overlaps: bool) -> Self {
        self.accessibility.check_illegal_overlaps = check_illegal_overlaps;
        self
    }
}

impl From<&str> for HarnessSnapshotOptions {
    fn from(name: &str) -> Self {
        Self::new(name)
    }
}

impl From<String> for HarnessSnapshotOptions {
    fn from(name: String) -> Self {
        Self::new(name)
    }
}

impl From<&HarnessSnapshotOptions> for HarnessSnapshotOptions {
    fn from(options: &HarnessSnapshotOptions) -> Self {
        options.clone()
    }
}

/// A text-snapshot failure for an accessibility tree.
#[derive(Debug)]
pub enum AccessibilitySnapshotError {
    /// The committed fixture could not be read.
    Read { path: PathBuf, source: io::Error },
    /// The current tree differs from the committed fixture.
    Mismatch {
        snapshot_path: PathBuf,
        new_path: PathBuf,
    },
    /// A fixture or diagnostic artifact could not be written.
    Write { path: PathBuf, source: io::Error },
}

impl Display for AccessibilitySnapshotError {
    fn fmt(&self, formatter: &mut std::fmt::Formatter<'_>) -> std::fmt::Result {
        match self {
            Self::Read { path, source } => write!(
                formatter,
                "Could not read accessibility snapshot at {}: {source}\n\
                 Run `UPDATE_SNAPSHOTS=1 cargo nextest run -p components` to create it.",
                path.display()
            ),
            Self::Mismatch {
                snapshot_path,
                new_path,
            } => write!(
                formatter,
                "Accessibility snapshot did not match: {}\n\
                 Wrote the current tree to: {}\n\
                 Review it, then run with `UPDATE_SNAPSHOTS=1` to accept it.",
                snapshot_path.display(),
                new_path.display()
            ),
            Self::Write { path, source } => {
                write!(
                    formatter,
                    "Could not write accessibility snapshot at {}: {source}",
                    path.display()
                )
            }
        }
    }
}

impl std::error::Error for AccessibilitySnapshotError {}

/// A visible interactive accessibility node without a usable accessible name.
#[derive(Clone, Debug, PartialEq)]
pub struct AccessibilityLabelViolation {
    description: AccessibilityNodeDescription,
    actions: Vec<Action>,
}

impl Display for AccessibilityLabelViolation {
    fn fmt(&self, formatter: &mut std::fmt::Formatter<'_>) -> std::fmt::Result {
        write!(
            formatter,
            "{} has no non-blank accessible name (actions: {})",
            self.description,
            self.actions
                .iter()
                .map(|action| format!("{action:?}"))
                .collect::<Vec<_>>()
                .join(", "),
        )
    }
}

/// Two unrelated visible accessibility nodes that collide in the same egui layer.
#[derive(Clone, Debug, PartialEq)]
pub struct AccessibilityOverlap {
    first: AccessibilityNodeDescription,
    second: AccessibilityNodeDescription,
    intersection: Rect,
}

impl Display for AccessibilityOverlap {
    fn fmt(&self, formatter: &mut std::fmt::Formatter<'_>) -> std::fmt::Result {
        write!(
            formatter,
            "{} overlaps {} at {}",
            self.first,
            self.second,
            format_rect(self.intersection),
        )
    }
}

/// A failure from either artifact produced by [`UiHarnessSnapshot::ui_harness`].
#[derive(Debug)]
pub struct UiHarnessSnapshotError {
    pixel: Option<Box<SnapshotError>>,
    accessibility: Option<Box<AccessibilitySnapshotError>>,
    labels: Vec<AccessibilityLabelViolation>,
    overlaps: Vec<AccessibilityOverlap>,
}

impl Display for UiHarnessSnapshotError {
    fn fmt(&self, formatter: &mut std::fmt::Formatter<'_>) -> std::fmt::Result {
        let mut sections = Vec::new();
        if let Some(error) = &self.pixel {
            sections.push(format!("Pixel snapshot failed:\n{error}"));
        }
        if let Some(error) = &self.accessibility {
            sections.push(format!("Accessibility snapshot failed:\n{error}"));
        }
        if !self.labels.is_empty() {
            sections.push(missing_labels_message(&self.labels));
        }
        if !self.overlaps.is_empty() {
            let overlaps = self
                .overlaps
                .iter()
                .map(ToString::to_string)
                .collect::<Vec<_>>()
                .join("\n");
            sections.push(format!("Illegal accessibility overlaps:\n{overlaps}"));
        }
        formatter.write_str(&sections.join("\n\n"))
    }
}

impl std::error::Error for UiHarnessSnapshotError {}

/// Adds deterministic AccessKit tree snapshots to an egui test harness.
pub trait AccessibilitySnapshot {
    /// Return the current AccessKit tree as agent-readable text.
    fn accessibility_tree(&self, options: &AccessibilityTreeOptions) -> String;

    /// Return unrelated visible nodes that overlap within the same egui layer.
    fn illegal_accessibility_overlaps(
        &self,
        options: &AccessibilityTreeOptions,
    ) -> Vec<AccessibilityOverlap>;

    /// Return visible interactive nodes whose accessible names are absent or blank.
    fn unlabeled_interactive_accessibility_nodes(
        &self,
        options: &AccessibilityTreeOptions,
    ) -> Vec<AccessibilityLabelViolation>;

    /// Compare the current tree with `{name}.accessibility.txt`.
    #[track_caller]
    fn accessibility_snapshot(&self, name: impl AsRef<str>) {
        self.accessibility_snapshot_with_options(name, &AccessibilityTreeOptions::default());
    }

    /// Compare the current tree using custom formatting and output options.
    #[track_caller]
    fn accessibility_snapshot_with_options(
        &self,
        name: impl AsRef<str>,
        options: &AccessibilityTreeOptions,
    ) {
        let labels = self.unlabeled_interactive_accessibility_nodes(options);
        let overlaps = self.illegal_accessibility_overlaps(options);
        if !labels.is_empty() {
            panic!("{}", missing_labels_message(&labels));
        }
        if !overlaps.is_empty() {
            panic!("{}", illegal_overlaps_message(&overlaps));
        }
        if let Err(error) = self.try_accessibility_snapshot_with_options(name, options) {
            panic!("{error}");
        }
    }

    /// Fallibly compare the current tree with its committed fixture.
    fn try_accessibility_snapshot_with_options(
        &self,
        name: impl AsRef<str>,
        options: &AccessibilityTreeOptions,
    ) -> Result<(), AccessibilitySnapshotError>;

    /// Write the current tree directly to `{name}.accessibility.txt` without comparing it.
    fn write_accessibility_tree(
        &self,
        name: impl AsRef<str>,
        options: &AccessibilityTreeOptions,
    ) -> Result<PathBuf, AccessibilitySnapshotError>;
}

/// Adds complete pixel and accessibility snapshots to an egui test harness.
pub trait UiHarnessSnapshot {
    /// Compare the rendered pixels and AccessKit tree for one named UI state.
    #[track_caller]
    fn ui_harness(&mut self, options: impl Into<HarnessSnapshotOptions>) {
        if let Err(error) = self.try_ui_harness(options) {
            panic!("{error}");
        }
    }

    /// Fallibly compare both artifacts for one named UI state.
    fn try_ui_harness(
        &mut self,
        options: impl Into<HarnessSnapshotOptions>,
    ) -> Result<(), UiHarnessSnapshotError>;
}

impl<State> AccessibilitySnapshot for Harness<'_, State> {
    fn accessibility_tree(&self, options: &AccessibilityTreeOptions) -> String {
        let viewport = self.ctx.viewport_rect();
        let pixels_per_point = self.ctx.pixels_per_point();
        let mut output = format!(
            "viewport: width={} height={} points, pixels_per_point={}\n",
            coordinate(viewport.width()),
            coordinate(viewport.height()),
            coordinate(pixels_per_point),
        );
        format_node(
            &mut output,
            &self.root(),
            pixels_per_point,
            0,
            true,
            options,
        );
        output
    }

    fn illegal_accessibility_overlaps(
        &self,
        options: &AccessibilityTreeOptions,
    ) -> Vec<AccessibilityOverlap> {
        if !options.check_illegal_overlaps {
            return Vec::new();
        }

        let nodes = current_accessibility_nodes(self);
        find_illegal_overlaps(&nodes)
    }

    fn unlabeled_interactive_accessibility_nodes(
        &self,
        _options: &AccessibilityTreeOptions,
    ) -> Vec<AccessibilityLabelViolation> {
        let nodes = current_accessibility_nodes(self);
        find_unlabeled_interactive_nodes(&nodes)
    }

    fn try_accessibility_snapshot_with_options(
        &self,
        name: impl AsRef<str>,
        options: &AccessibilityTreeOptions,
    ) -> Result<(), AccessibilitySnapshotError> {
        let paths = snapshot_paths(&options.output_path, name.as_ref());
        create_parent_directory(&paths.snapshot_path)?;

        let current = self.accessibility_tree(options);
        let mode = SnapshotMode::from_env();
        let previous = match std::fs::read_to_string(&paths.snapshot_path) {
            Ok(previous) => previous,
            Err(source) if source.kind() == io::ErrorKind::NotFound && mode.is_update() => {
                return update_snapshot(&paths, &current);
            }
            Err(source) => {
                write_file(&paths.new_path, &current)?;
                return Err(AccessibilitySnapshotError::Read {
                    path: paths.snapshot_path,
                    source,
                });
            }
        };

        if previous == current && mode != SnapshotMode::UpdateAll {
            remove_diagnostic_files(&paths)?;
            return Ok(());
        }

        match mode {
            SnapshotMode::Test => {
                remove_file_if_present(&paths.old_path)?;
                write_file(&paths.new_path, &current)?;
                Err(AccessibilitySnapshotError::Mismatch {
                    snapshot_path: paths.snapshot_path,
                    new_path: paths.new_path,
                })
            }
            SnapshotMode::UpdateFailing | SnapshotMode::UpdateAll => {
                update_snapshot(&paths, &current)
            }
        }
    }

    fn write_accessibility_tree(
        &self,
        name: impl AsRef<str>,
        options: &AccessibilityTreeOptions,
    ) -> Result<PathBuf, AccessibilitySnapshotError> {
        let path = snapshot_paths(&options.output_path, name.as_ref()).snapshot_path;
        create_parent_directory(&path)?;
        write_file(&path, &self.accessibility_tree(options))?;
        Ok(path)
    }
}

pub mod board;

mod accessibility;
mod harness;
mod snapshot_files;

use accessibility::*;
use snapshot_files::*;

#[cfg(test)]
mod tests;

/// Click the primary pointer button at `position`, the way a user does
/// (move, press, release), without running a frame.
pub fn primary_click<State>(harness: &mut Harness<'_, State>, position: Pos2) {
    primary_press(harness, position);
    primary_release(harness, position);
}

/// Click the centre of the node labelled `label` with the pointer (through the
/// hit test, not AccessKit), then let the frame settle.
///
/// Not for tests with a live worker (Kind): its results keep repainting, so the
/// frame never settles. Wait for the control there, then `get_by_label(..).click()`.
pub fn click_label<State>(harness: &mut Harness<'_, State>, label: &str) {
    use egui_kittest::kittest::Queryable as _;
    let position = harness.get_by_label(label).rect().center();
    primary_click(harness, position);
    harness.run();
}

/// Take the pointer off the window, so no hover state shows in a snapshot.
pub fn rest_pointer<State>(harness: &mut Harness<'_, State>) {
    harness.event(egui::Event::PointerGone);
    harness.run();
}

/// Move the pointer to `position` and press the primary button there.
pub fn primary_press<State>(harness: &mut Harness<'_, State>, position: Pos2) {
    primary_button(harness, position, true);
}

/// Move the pointer to `position` and release the primary button there.
pub fn primary_release<State>(harness: &mut Harness<'_, State>, position: Pos2) {
    primary_button(harness, position, false);
}

fn primary_button<State>(harness: &mut Harness<'_, State>, position: Pos2, pressed: bool) {
    harness.event(egui::Event::PointerMoved(position));
    harness.event(egui::Event::PointerButton {
        pos: position,
        button: egui::PointerButton::Primary,
        pressed,
        modifiers: egui::Modifiers::default(),
    });
}

/// Click at `position` (press and release in separate frames, as a user
/// does) and return every text the frames copied to the clipboard.
pub fn click_and_collect_copies<State>(
    harness: &mut Harness<'_, State>,
    position: Pos2,
) -> Vec<String> {
    let mut copied = Vec::new();
    let mut collect =
        |harness: &mut Harness<'_, State>| {
            harness.step();
            copied.extend(
                harness.output().platform_output.commands.iter().filter_map(
                    |command| match command {
                        egui::OutputCommand::CopyText(text) => Some(text.clone()),
                        _ => None,
                    },
                ),
            );
        };
    primary_press(harness, position);
    collect(harness);
    primary_release(harness, position);
    collect(harness);
    collect(harness);
    copied
}

/// A harness `width` × `height` points showing `scene` on the canvas. With a
/// `padding`, the scene is inset by it and its items are spaced 8 points
/// across and 12 down (a gallery of states); without, it starts at the
/// window's corner with no spacing (stacked window chrome).
pub fn canvas_harness(
    width: f32,
    height: f32,
    padding: Option<f32>,
    scene: impl Fn(&mut egui::Ui) + 'static,
) -> Harness<'static> {
    use crate::design::space;
    use crate::design::theme::ThemeExt as _;
    let mut harness = harness_builder()
        .with_size(egui::vec2(width, height))
        .build_ui(move |ui| {
            let canvas = ui.tokens().surface.canvas;
            ui.ctx()
                .layer_painter(egui::LayerId::background())
                .rect_filled(ui.ctx().content_rect(), 0, canvas);
            match padding {
                Some(padding) => {
                    egui::Frame::new()
                        .inner_margin(egui::Margin::same(padding as i8))
                        .show(ui, |ui| {
                            ui.set_min_size(ui.available_size());
                            ui.spacing_mut().item_spacing = egui::vec2(space::S8, space::S12);
                            scene(ui);
                        });
                }
                None => {
                    ui.spacing_mut().item_spacing = egui::Vec2::ZERO;
                    scene(ui);
                }
            }
        });
    harness.run();
    harness
}
