//! AccessKit semantics of the containers the components draw themselves
//! (dialogs, blades, toasts, banners, the sidebar), which egui exposes as
//! nameless, boundless [`Ui`] nodes.

use egui::accesskit::Role;
use egui::{Id, Rect, Response, Ui};

/// How a container is named.
#[derive(Clone, Copy, Debug)]
pub(crate) enum Name<'a> {
    /// By these words.
    Label(&'a str),
    /// By the label widget `Id` inside it (its title), so the words are not
    /// read or found twice.
    LabelledBy(Id),
}

/// Give the AccessKit node of the container `ui` its `role`, `name` and,
/// when known, the `bounds` it paints.
pub(crate) fn describe_container(ui: &Ui, role: Role, name: Name<'_>, bounds: Option<Rect>) {
    describe_node(ui.ctx(), ui.unique_id(), role, name, bounds);
}

/// [`describe_container`] for the container whose node is `id`.
pub(crate) fn describe_node(
    ctx: &egui::Context,
    id: Id,
    role: Role,
    name: Name<'_>,
    bounds: Option<Rect>,
) {
    ctx.accesskit_node_builder(id, |node| {
        node.set_role(role);
        match name {
            Name::Label(label) => node.set_label(label),
            Name::LabelledBy(label) => node.set_labelled_by(vec![label.accesskit_id()]),
        }
        if let Some(rect) = bounds {
            node.set_bounds(egui::accesskit::Rect {
                x0: rect.min.x.into(),
                y0: rect.min.y.into(),
                x1: rect.max.x.into(),
                y1: rect.max.y.into(),
            });
        }
    });
}

/// The node of the popup (or other area) `ui` is shown in: egui puts the
/// popup's contents under it, so it is the node to describe the popup by.
pub(crate) fn popup_node(ui: &Ui) -> Option<Id> {
    ui.stack()
        .iter()
        .find(|frame| frame.is_area_ui())
        .map(|frame| frame.unique_id)
}

/// Name the menu shown in `response` `label`, with its painted bounds. A
/// popup menu is the node of its popup's `Ui` (`node`, see [`popup_node`]),
/// which holds the items; a menu drawn in place is the node of `response`.
pub(crate) fn describe_menu(response: &Response, node: Option<Id>, label: &str) {
    describe_node(
        &response.ctx,
        node.unwrap_or(response.id),
        Role::Menu,
        Name::Label(label),
        Some(response.rect),
    );
}
