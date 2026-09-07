/** @odoo-module */
/**
 * Camping patch for the GeoengineController.
 *
 * The standard controller opens the record selected in the map info box
 * ("OPEN" button) through a plain act_window dialog (target: "new"),
 * which offers no way to switch to full screen. Open a FormViewDialog
 * instead: its header includes the expand button (fa-expand) that
 * reopens the record as a full-page form view.
 */
import {FormViewDialog} from "@web/views/view_dialogs/form_view_dialog";
import {GeoengineController} from "@base_geoengine/js/views/geoengine/geoengine_controller/geoengine_controller.esm";
import {patch} from "@web/core/utils/patch";

patch(GeoengineController.prototype, {
    /**
     * @override
     * @param {String} resModel
     * @param {Number} resId
     * @param {Array} viewId views descriptor like [[id, "form"]] or null
     */
    async openRecord(resModel, resId, viewId) {
        let formViewId =
            Array.isArray(viewId) && viewId.length ? viewId[0][0] : false;
        if (!formViewId) {
            const {views} = await this.view.loadViews({
                resModel,
                views: [[false, "form"]],
            });
            formViewId = views.form.id;
        }
        const record = this.model.root.records.find((rec) => rec.resId === resId);
        this.addDialog(FormViewDialog, {
            resModel,
            resId,
            viewId: formViewId,
            title: record?.data?.display_name || undefined,
            // Same behavior as the original dialog (context edit/create
            // disabled): read-only with a Close button.
            preventEdit: true,
            preventCreate: true,
        });
    },
});
