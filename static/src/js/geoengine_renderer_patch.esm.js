/** @odoo-module */
/**
 * Camping-specific patches for the GeoengineRenderer.
 *
 * Projection handling and geometry normalization (Polygon → MultiPolygon)
 * are now handled by the geoengine_swisstopo module.
 *
 * This patch provides:
 * - waitForOl guard for renderMap/renderVectorLayers
 * - Camping-specific zoom (center on camping point)
 * - Custom color mapping for camping.place actual_state
 * - Improved selectStyle for MultiPolygon
 */
import {GeoengineRenderer} from "@base_geoengine/js/views/geoengine/geoengine_renderer/geoengine_renderer.esm";
import {patch} from "@web/core/utils/patch";

/* global ol, chroma, geostats, console */

let olReadyPromise = null;

function normalizeError(error, fallbackMessage) {
    if (error instanceof Error) {
        return error;
    }
    if (typeof error === "string" && error.trim()) {
        return new Error(error);
    }
    return new Error(fallbackMessage);
}

function createPolygonSelectionStyle(feature) {
    const featureColor = feature?.values_?.attributes?.color;
    const fillColor = featureColor
        ? chroma(featureColor).alpha(0.4).css()
        : "rgba(0, 153, 255, 0.4)";
    return new ol.style.Style({
        fill: new ol.style.Fill({color: fillColor}),
        stroke: new ol.style.Stroke({
            color: [0, 153, 255, 1],
            width: 2,
        }),
        zIndex: Infinity,
    });
}

/**
 * Returns a promise that resolves once the global `ol` object is defined.
 * Polls every 50ms, up to 10 seconds (200 attempts).
 */
function waitForOl() {
    if (olReadyPromise) {
        return olReadyPromise;
    }

    olReadyPromise = new Promise((resolve, reject) => {
        let attempts = 0;
        const check = () => {
            if (typeof ol !== "undefined") {
                resolve();
            } else if (attempts++ > 200) {
                reject(new Error("OpenLayers (ol) failed to load after 10s"));
            } else {
                setTimeout(check, 50);
            }
        };
        check();
    }).catch((error) => {
        olReadyPromise = null;
        throw normalizeError(
            error,
            "OpenLayers (ol) failed to load (unknown error)"
        );
    });

    return olReadyPromise;
}

/**
 * Custom color mapping for camping.place actual_state field.
 * Libre = vert, location = jaune, reservation = orange, etc.
 * Rouge est réservé pour signaler un problème.
 */
const STATE_COLORS = {
    libre: "#4CAF50", // vert — place disponible
    location: "#FFC107", // jaune — place louée
    reservation: "#FF9800", // orange — place réservée
    loc_caravane: "#2196F3", // bleu — caravane en location
    loc_mobilhome: "#9C27B0", // violet — mobilhome en location
};
const DEFAULT_LIBRE_COLOR = "#4CAF50"; // vert pour "Libre"
// vert clair — occupée aujourd'hui, libre toute la saison prochaine
// ("libre dès la saison prochaine", camping/models/camping.py FREE_FROM_NEXT_SEASON)
const FREE_FROM_NEXT_SEASON_COLOR = "#B2FF59";
const LEGEND_MAX_ITEMS = 10;

function getStateColor(value, opacity) {
    const lower = (value || "").toLowerCase();
    const hex =
        STATE_COLORS[lower] ||
        (lower.startsWith("libre dès") && FREE_FROM_NEXT_SEASON_COLOR) ||
        (lower.startsWith("libre") ? DEFAULT_LIBRE_COLOR : "#9E9E9E");
    return typeof chroma !== "undefined" ? chroma(hex).alpha(opacity).css() : hex;
}

/**
 * Center the map on a feature's geometry and apply a relative zoom delta.
 * Animated for a smooth UX. Used by both magnifier buttons in the record panel.
 *
 * @param {ol.View} view - the map view
 * @param {ol.Feature} feature - the target feature
 * @param {number} delta - +1 to zoom in one step, -1 to zoom out one step
 */
function centerAndStepZoom(view, feature, delta) {
    if (!view || !feature?.getGeometry?.()) {
        return;
    }
    const extent = feature.getGeometry().getExtent();
    const center = ol.extent.getCenter(extent);
    const currentZoom = view.getZoom() ?? 0;
    const minZoom = view.getMinZoom?.() ?? 0;
    const maxZoom = view.getMaxZoom?.() ?? 28;
    const targetZoom = Math.min(Math.max(currentZoom + delta, minZoom), maxZoom);
    view.animate({center, zoom: targetZoom, duration: 300});
}

patch(GeoengineRenderer.prototype, {
    /**
     * Resolve the OpenLayers feature matching a record.
     *
     * The consolidated base_geoengine renderer assigns `feature.setId(resId)`
     * and exposes only `this.vectorSource` (the last rendered layer). To stay
     * robust with multiple overlays, we also scan every rendered vector layer
     * source. Returns null when nothing matches (caller falls back to default).
     */
    getFeatureForRecord(record) {
        if (!record || record.resId === undefined) {
            return null;
        }
        const sources = [];
        if (this.vectorSource) {
            sources.push(this.vectorSource);
        }
        (this.vectorLayersResult || []).forEach((layer) => {
            const source = layer?.getSource?.();
            if (source && !sources.includes(source)) {
                sources.push(source);
            }
        });
        for (const source of sources) {
            const feature = source.getFeatureById?.(record.resId);
            if (feature) {
                return feature;
            }
        }
        return null;
    },

    /**
     * Magnifier "+" — center on the record's feature, increment the zoom
     * by one step. Each click zooms in further (incremental, not a fixed fit).
     */
    zoomOnFeature(record) {
        const feature = this.getFeatureForRecord(record);
        if (feature) {
            centerAndStepZoom(this.map?.getView(), feature, +1);
            return;
        }
        return super.zoomOnFeature(...arguments);
    },

    /**
     * Magnifier "-" (bound to this method in geoengine_renderer.xml) —
     * when called with a record, center on it and decrement the zoom by one
     * step. Otherwise fall back to the "fit to all/first" behavior used at
     * initial render.
     */
    getOriginalZoom(record) {
        // Called from the "-" magnifier with a record → zoom out around it
        if (record && record.resId !== undefined) {
            const feature = this.getFeatureForRecord(record);
            if (feature) {
                centerAndStepZoom(this.map?.getView(), feature, -1);
                return;
            }
        }

        // No record (initial render): keep the original "fit" behavior
        const firstRecord = this.props?.data?.records?.[0];
        const firstFeature = this.getFeatureForRecord(firstRecord);
        if (firstFeature?.getGeometry?.()) {
            const mapView = this.map.getView();
            if (mapView) {
                mapView.fit(firstFeature.getGeometry(), {maxZoom: 18});
            }
            return;
        }

        const ctx = this.env?.config?.context || {};
        const lon = ctx.default_camping_lon;
        const lat = ctx.default_camping_lat;

        if (typeof lon === "number" && typeof lat === "number") {
            const center = [lon, lat];
            const mapView = this.map.getView();
            if (mapView) {
                // Check if we have features with a valid extent to fit
                try {
                    const visibleLayer = this.vectorLayersResult?.find(
                        (res) => res.values_.visible === true
                    );
                    if (visibleLayer) {
                        const extent = visibleLayer.getSource().getExtent();
                        const infinite = [
                            Infinity, Infinity, -Infinity, -Infinity,
                        ];
                        if (
                            JSON.stringify(extent) !==
                            JSON.stringify(infinite)
                        ) {
                            // Features exist: fit to their extent
                            mapView.fit(extent, {maxZoom: 17});
                            return;
                        }
                    }
                } catch {
                    // Ignore — fall through to center on camping
                }
                // No features or error: center on camping point
                mapView.setCenter(center);
                mapView.setZoom(18);
            }
            return;
        }

        // No camping coordinates in context — default behavior
        return super.getOriginalZoom(...arguments);
    },
    styleVectorLayerColored(cfg, data) {
        // Only override for actual_state attribute — delegate everything else
        if (
            !cfg.attribute_field_id ||
            cfg.attribute_field_id[1] !== "actual_state"
        ) {
            return super.styleVectorLayerColored(cfg, data);
        }

        const indicator = cfg.attribute_field_id[1];
        const values = this.extractLayerValues(cfg, data);
        const opacity = cfg.layer_opacity;
        const serie = new geostats(values);
        const vals = serie.getClassUniqueValues();

        // Build color array matching unique values order
        const colors = vals.map((val) => getStateColor(val, opacity));

        // Create OpenLayers styles from colors
        const styles_map = this.createStylesWithColors(colors);

        // Generate legend
        let legend = null;
        if (vals.length <= LEGEND_MAX_ITEMS) {
            legend = serie.getHtmlLegend(colors, cfg.name, 1);
        }

        return {
            style: (feature) => {
                const value = feature.get("attributes")[indicator];
                const color_idx = this.getClass(value, vals);
                let label_text = feature.values_.attributes.label;
                if (label_text === false) {
                    label_text = "";
                }
                if (
                    color_idx !== undefined &&
                    colors[color_idx] &&
                    styles_map[colors[color_idx]]
                ) {
                    styles_map[colors[color_idx]][0].text_.text_ =
                        label_text.toString();
                    return styles_map[colors[color_idx]];
                }
                // Fallback: grey
                const fallback = getStateColor("", opacity);
                if (!styles_map[fallback]) {
                    const extra = this.createStylesWithColors([fallback]);
                    Object.assign(styles_map, extra);
                }
                styles_map[fallback][0].text_.text_ = label_text.toString();
                return styles_map[fallback];
            },
            legend,
        };
    },
    async renderMap() {
        try {
            if (typeof ol === "undefined") {
                await waitForOl();
            }
            return await super.renderMap(...arguments);
        } catch (error) {
            console.error(
                "base_geoengine_camping: renderMap aborted:",
                normalizeError(error, "renderMap failed")
            );
            return;
        }
    },
    async renderVectorLayers() {
        try {
            if (typeof ol === "undefined") {
                await waitForOl();
            }
            return await super.renderVectorLayers(...arguments);
        } catch (error) {
            console.error(
                "base_geoengine_camping: renderVectorLayers aborted:",
                normalizeError(error, "renderVectorLayers failed")
            );
            return;
        }
    },
    onDisplayPopupRecord(record) {
        if (!this.vectorSource) {
            // Vector layers not yet rendered — retry after a short delay
            setTimeout(() => this.onDisplayPopupRecord(record), 200);
            return;
        }
        super.onDisplayPopupRecord(...arguments);
    },
    selectStyle(feature) {
        const geometryType = feature?.getGeometry?.()?.getType?.();
        switch (geometryType) {
            case "Point":
                return new ol.style.Style({
                    image: new ol.style.Circle({
                        radius: 6,
                        fill: new ol.style.Fill({
                            color: [0, 153, 255, 1],
                        }),
                        stroke: new ol.style.Stroke({
                            color: [255, 255, 255, 1],
                            width: 1.5,
                        }),
                    }),
                    zIndex: Infinity,
                });
            case "Polygon":
            case "MultiPolygon":
                return createPolygonSelectionStyle(feature);
            default:
                return super.selectStyle(...arguments);
        }
    },
});
