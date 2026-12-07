"use client";

import { useCallback, useEffect, useRef, useState, type CSSProperties } from "react";
import UseAnimations, {
  type Animation,
  type EventProps,
  type Interaction,
} from "react-useanimations";

export type AnimatedIconProps = {
  animation: Animation;
  size?: number;
  className?: string;
  interaction?: Interaction;
  active?: boolean;
  speed?: number;
  loop?: boolean | number;
  autoplay?: boolean;
  strokeColor?: string;
  fillColor?: string;
  knockoutColor?: string;
  triggerParent?: boolean;
  style?: CSSProperties;
  "aria-label"?: string;
};

export function AnimatedIcon({
  animation,
  size = 20,
  className = "",
  interaction,
  active,
  speed,
  loop,
  autoplay,
  strokeColor = "currentColor",
  fillColor,
  knockoutColor,
  triggerParent = true,
  style,
  "aria-label": ariaLabel,
}: AnimatedIconProps) {
  const [mounted, setMounted] = useState(false);
  const spanRef = useRef<HTMLElement | null>(null);
  const uaRefHolder = useRef<((element: HTMLElement | null) => void) | null>(null);
  const eventPropsRef = useRef<EventProps | null>(null);
  const lastPointerTypeRef = useRef<string>("mouse");
  const effectiveInteraction = interaction ?? animation.interaction ?? "click-replay";

  useEffect(() => {
    setMounted(true);
  }, []);

  const handleSpanRef = useCallback((el: HTMLElement | null) => {
    spanRef.current = el;
    uaRefHolder.current?.(el);
  }, []);

  useEffect(() => {
    if (!mounted || !triggerParent) return;
    const spanEl = spanRef.current;
    if (!spanEl) return;

    const target = spanEl.closest("button, a, [role='button']") as HTMLElement | null;
    if (!target || target === spanEl) return;

    const isDisabled = () =>
      (target as HTMLButtonElement).disabled === true ||
      target.getAttribute("aria-disabled") === "true";

    const onPointerEnter = (e: globalThis.PointerEvent) => {
      lastPointerTypeRef.current = e.pointerType || "mouse";
      if (isDisabled()) return;
      eventPropsRef.current?.onPointerEnter({
        pointerType: e.pointerType,
        currentTarget: target,
        defaultPrevented: false,
      } as unknown as React.PointerEvent<HTMLElement>);
    };

    const onMouseEnter = () => {
      if (isDisabled()) return;
      if (lastPointerTypeRef.current === "touch") return;
      eventPropsRef.current?.onMouseEnter({
        currentTarget: target,
        defaultPrevented: false,
      } as unknown as React.MouseEvent<HTMLElement>);
    };

    const onMouseLeave = () => {
      if (lastPointerTypeRef.current === "touch") return;
      eventPropsRef.current?.onMouseLeave({
        currentTarget: target,
        defaultPrevented: false,
      } as unknown as React.MouseEvent<HTMLElement>);
    };

    const onFocus = () => {
      if (isDisabled()) return;
      eventPropsRef.current?.onFocus({
        currentTarget: target,
        defaultPrevented: false,
      } as unknown as React.FocusEvent<HTMLElement>);
    };

    const onBlur = () => {
      eventPropsRef.current?.onBlur({
        currentTarget: target,
        defaultPrevented: false,
      } as unknown as React.FocusEvent<HTMLElement>);
    };

    const onClick = () => {
      if (isDisabled()) return;
      if (effectiveInteraction === "click-replay") {
        eventPropsRef.current?.onClick({
          currentTarget: target,
          defaultPrevented: false,
        } as unknown as React.MouseEvent<HTMLElement>);
      } else if (effectiveInteraction === "hover-replay") {
        eventPropsRef.current?.onPointerEnter({
          pointerType: "mouse",
          currentTarget: target,
          defaultPrevented: false,
        } as unknown as React.PointerEvent<HTMLElement>);
        eventPropsRef.current?.onMouseEnter({
          currentTarget: target,
          defaultPrevented: false,
        } as unknown as React.MouseEvent<HTMLElement>);
      }
    };

    target.addEventListener("pointerenter", onPointerEnter, { passive: true });
    target.addEventListener("mouseenter", onMouseEnter, { passive: true });
    target.addEventListener("mouseleave", onMouseLeave, { passive: true });
    target.addEventListener("focus", onFocus, { passive: true });
    target.addEventListener("blur", onBlur, { passive: true });
    target.addEventListener("click", onClick);

    return () => {
      target.removeEventListener("pointerenter", onPointerEnter);
      target.removeEventListener("mouseenter", onMouseEnter);
      target.removeEventListener("mouseleave", onMouseLeave);
      target.removeEventListener("focus", onFocus);
      target.removeEventListener("blur", onBlur);
      target.removeEventListener("click", onClick);
    };
  }, [mounted, triggerParent, effectiveInteraction]);

  const mergedStyle: CSSProperties = {
    ...(knockoutColor ? ({ "--ua-knockout": knockoutColor } as CSSProperties) : {}),
    ...style,
  };

  if (!mounted) {
    return (
      <span
        aria-hidden={ariaLabel ? undefined : true}
        role={ariaLabel ? "img" : undefined}
        aria-label={ariaLabel}
        className={`inline-flex shrink-0 items-center justify-center ${className}`}
        style={{
          display: "inline-flex",
          flexShrink: 0,
          overflow: "hidden",
          width: size,
          height: size,
          alignItems: "center",
          justifyContent: "center",
          lineHeight: 0,
          ...mergedStyle,
        }}
      />
    );
  }

  return (
    <UseAnimations
      animation={animation}
      interaction={effectiveInteraction}
      active={active}
      size={size}
      speed={speed}
      loop={loop}
      autoplay={autoplay}
      strokeColor={strokeColor}
      fillColor={fillColor}
      className={className}
      style={mergedStyle}
      aria-label={ariaLabel}
      render={(eventProps, animationProps) => {
        eventPropsRef.current = eventProps;
        const { ref: uaRef, style: uaStyle, className: uaClassName, ...restAnim } = animationProps;
        uaRefHolder.current = uaRef;

        return (
          <span
            {...restAnim}
            {...(triggerParent ? {} : eventProps)}
            ref={handleSpanRef}
            className={`inline-flex shrink-0 items-center justify-center ${uaClassName ?? ""}`}
            style={{
              ...uaStyle,
              display: "inline-flex",
              alignItems: "center",
              justifyContent: "center",
              lineHeight: 0,
            }}
          />
        );
      }}
    />
  );
}
